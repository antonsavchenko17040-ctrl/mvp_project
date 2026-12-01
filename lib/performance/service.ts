import type { PerformanceMeasureStatus, Prisma } from "@prisma/client";

import { writeAuditLog } from "@/lib/audit-log";
import { db } from "@/lib/db";
import {
  hasPerformanceRole,
  sharesPerformanceDepartment,
  type PerformanceAccess,
} from "@/lib/performance/access";
import { PerformanceError } from "@/lib/performance/errors";
import {
  calendarYearInKyiv,
  performanceMeasureNumber,
  performanceStatusLabel,
} from "@/lib/performance/labels";
import { ensurePerformanceSchema } from "@/lib/performance/migrate";
import { PERFORMANCE_INDICATORS } from "@/lib/reporting/catalog";
import { assertPerformanceTransition, resultFieldsEditable } from "@/lib/performance/workflow";

export type PerformanceActor = {
  id: string;
  email: string;
  fullName: string;
  role: string;
};

const measureInclude = {
  group: { include: { folder: true } },
  departments: { include: { department: { select: { id: true, name: true } } } },
} satisfies Prisma.PerformanceMeasureInclude;

type MeasureBundle = Prisma.PerformanceMeasureGetPayload<{ include: typeof measureInclude }>;

async function ready() {
  await ensurePerformanceSchema();
}

async function audit(
  actor: PerformanceActor,
  action: string,
  entityType: "performance_year_folder" | "performance_group" | "performance_measure",
  entityId: string,
  summary: string,
  changes: Array<{ field: string; before: unknown; after: unknown }>,
) {
  await writeAuditLog({
    actor,
    actorRole: actor.role,
    action,
    entityType,
    entityId,
    summary,
    difference: { changes },
    reportingType: PERFORMANCE_INDICATORS,
  });
}

function assertFolderOpen(folder: { archivedAt: Date | null }) {
  if (folder.archivedAt) {
    throw new PerformanceError("Річну папку архівовано. Редагування недоступне.");
  }
}

function departmentIdsOf(measure: MeasureBundle): string[] {
  return measure.departments.map((link) => link.departmentId);
}

async function nextGroupPosition(tx: Prisma.TransactionClient, folderId: string): Promise<number> {
  const last = await tx.performanceMeasureGroup.findFirst({
    where: { folderId },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  return (last?.position ?? 0) + 1;
}

async function nextMeasurePosition(tx: Prisma.TransactionClient, groupId: string): Promise<number> {
  const last = await tx.performanceMeasure.findFirst({
    where: { groupId },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  return (last?.position ?? 0) + 1;
}

async function assertActiveDepartments(ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const rows = await db.department.findMany({
    where: { id: { in: ids }, isActive: true },
    select: { id: true },
  });
  if (rows.length !== ids.length) {
    throw new PerformanceError("Оберіть підрозділ із довідника ССП.");
  }
  return ids;
}

async function loadMeasure(id: string): Promise<MeasureBundle> {
  await ready();
  const measure = await db.performanceMeasure.findUnique({ where: { id }, include: measureInclude });
  if (!measure) throw new PerformanceError("Захід не знайдено.");
  return measure;
}

function assertFresh(measure: MeasureBundle, expectedUpdatedAt: number) {
  if (!Number.isFinite(expectedUpdatedAt) || measure.updatedAt.getTime() !== expectedUpdatedAt) {
    throw new PerformanceError("Захід змінено іншим користувачем. Оновіть сторінку та повторіть дію.");
  }
}

async function commitMeasure(
  measure: MeasureBundle,
  expectedUpdatedAt: number,
  data: Prisma.PerformanceMeasureUpdateManyMutationInput,
  extra?: (tx: Prisma.TransactionClient) => Promise<void>,
): Promise<MeasureBundle> {
  return db.$transaction(async (tx) => {
    const current = await tx.performanceMeasure.findUnique({ where: { id: measure.id } });
    if (!current || current.updatedAt.getTime() !== expectedUpdatedAt) {
      throw new PerformanceError("Захід змінено іншим користувачем. Оновіть сторінку та повторіть дію.");
    }
    const updated = await tx.performanceMeasure.updateMany({
      where: { id: measure.id, updatedAt: current.updatedAt, status: current.status },
      data,
    });
    if (updated.count !== 1) {
      throw new PerformanceError("Захід змінено іншим користувачем. Оновіть сторінку та повторіть дію.");
    }
    if (extra) await extra(tx);
    const next = await tx.performanceMeasure.findUnique({ where: { id: measure.id }, include: measureInclude });
    if (!next) throw new PerformanceError("Захід не знайдено.");
    return next;
  });
}

async function notify(input: {
  role: "ssp" | "manager" | "analyst";
  departmentIds?: string[];
  measure: MeasureBundle;
  message: string;
  excludeProfileId: string;
}) {
  const year = input.measure.group.folder.year;
  const profiles = await db.profile.findMany({
    where: {
      isActive: true,
      id: { not: input.excludeProfileId },
      reportingRoles: { some: { reportingType: PERFORMANCE_INDICATORS, role: input.role } },
      ...(input.departmentIds
        ? { departmentMemberships: { some: { departmentId: { in: input.departmentIds } } } }
        : {}),
    },
    select: { id: true },
  });
  if (profiles.length === 0) return;
  const href = `/performance/${input.role}/years/${year}/measures/${input.measure.id}`;
  await db.performanceNotice.createMany({
    data: profiles.map((profile) => ({
      profileId: profile.id,
      measureId: input.measure.id,
      message: input.message,
      href,
    })),
  });
}

function displayNumber(measure: MeasureBundle): string {
  return performanceMeasureNumber(measure.group.position, measure.position);
}

export async function createPerformanceFolder(actor: PerformanceActor, access: PerformanceAccess, year: number) {
  await ready();
  if (!hasPerformanceRole(access, "editor")) {
    throw new PerformanceError("Створювати річні папки можуть редактор і адміністратор.");
  }
  if (!Number.isInteger(year) || year < 2000) {
    throw new PerformanceError("Вкажіть коректний рік.");
  }
  if (year > calendarYearInKyiv()) {
    throw new PerformanceError("Рік не може бути більшим за поточний.");
  }
  try {
    const folder = await db.performanceYearFolder.create({
      data: { year, createdById: actor.id },
    });
    await audit(actor, "performance.folder_created", "performance_year_folder", folder.id, `Створено річну папку ${year}.`, [
      { field: "year", before: null, after: year },
    ]);
    return folder;
  } catch (error) {
    if (typeof error === "object" && error && "code" in error && error.code === "P2002") {
      throw new PerformanceError("Папка за цей рік уже існує.");
    }
    throw error;
  }
}

export async function createPerformanceGroup(
  actor: PerformanceActor,
  access: PerformanceAccess,
  year: number,
  title: string,
) {
  await ready();
  if (!hasPerformanceRole(access, "editor")) {
    throw new PerformanceError("Створювати групи заходів можуть редактор і адміністратор.");
  }
  const name = title.replace(/\s+/g, " ").trim();
  if (!name) throw new PerformanceError("Вкажіть назву групи заходів.");
  const folder = await db.performanceYearFolder.findUnique({ where: { year } });
  if (!folder) throw new PerformanceError("Річну папку не знайдено.");
  assertFolderOpen(folder);
  const group = await db.$transaction(async (tx) => {
    const position = await nextGroupPosition(tx, folder.id);
    return tx.performanceMeasureGroup.create({
      data: { folderId: folder.id, title: name, position },
    });
  });
  await audit(actor, "performance.group_created", "performance_group", group.id, `Створено групу заходів «${name}».`, [
    { field: "title", before: null, after: name },
    { field: "position", before: null, after: group.position },
  ]);
  return group;
}

type MeasureDraftInput = {
  groupId?: string;
  newGroupTitle?: string;
  activityText: string;
  criteriaText: string;
  departmentIds: string[];
  assign: boolean;
};

async function resolveGroup(
  tx: Prisma.TransactionClient,
  folderId: string,
  input: MeasureDraftInput,
): Promise<{ id: string; position: number; title: string; created: boolean }> {
  if (input.groupId) {
    const group = await tx.performanceMeasureGroup.findFirst({
      where: { id: input.groupId, folderId },
    });
    if (!group) throw new PerformanceError("Групу заходів не знайдено.");
    return { id: group.id, position: group.position, title: group.title, created: false };
  }
  const title = (input.newGroupTitle ?? "").replace(/\s+/g, " ").trim();
  if (!title) throw new PerformanceError("Вкажіть групу заходів.");
  const position = await nextGroupPosition(tx, folderId);
  const group = await tx.performanceMeasureGroup.create({
    data: { folderId, title, position },
  });
  return { id: group.id, position: group.position, title: group.title, created: true };
}

function assertAssignable(input: MeasureDraftInput) {
  if (!input.activityText.trim() || !input.criteriaText.trim() || input.departmentIds.length === 0) {
    throw new PerformanceError("Заповніть назву заходу, критерії оцінки та відповідальний підрозділ.");
  }
}

export async function createPerformanceMeasure(
  actor: PerformanceActor,
  access: PerformanceAccess,
  year: number,
  input: MeasureDraftInput,
) {
  await ready();
  if (!hasPerformanceRole(access, "editor")) {
    throw new PerformanceError("Створювати заходи можуть редактор і адміністратор.");
  }
  const folder = await db.performanceYearFolder.findUnique({ where: { year } });
  if (!folder) throw new PerformanceError("Річну папку не знайдено.");
  assertFolderOpen(folder);
  const departmentIds = await assertActiveDepartments(input.departmentIds);
  if (input.assign) assertAssignable({ ...input, departmentIds });

  const created = await db.$transaction(async (tx) => {
    const group = await resolveGroup(tx, folder.id, { ...input, departmentIds });
    const position = await nextMeasurePosition(tx, group.id);
    const status: PerformanceMeasureStatus = input.assign ? "in_progress" : "draft";
    const measure = await tx.performanceMeasure.create({
      data: {
        groupId: group.id,
        position,
        activityText: input.activityText.trim(),
        criteriaText: input.criteriaText.trim(),
        status,
        departments: { create: departmentIds.map((departmentId) => ({ departmentId })) },
      },
      include: measureInclude,
    });
    return { measure, groupCreated: group.created, group };
  });

  if (created.groupCreated) {
    await audit(
      actor,
      "performance.group_created",
      "performance_group",
      created.group.id,
      `Створено групу заходів «${created.group.title}».`,
      [{ field: "title", before: null, after: created.group.title }],
    );
  }
  await audit(
    actor,
    input.assign ? "performance.measure_assigned" : "performance.measure_created",
    "performance_measure",
    created.measure.id,
    input.assign
      ? `Показник №${displayNumber(created.measure)} передано в роботу.`
      : `Створено чернетку показника №${displayNumber(created.measure)}.`,
    [
      { field: "status", before: null, after: performanceStatusLabel(created.measure.status) },
      { field: "activityText", before: null, after: created.measure.activityText },
      { field: "criteriaText", before: null, after: created.measure.criteriaText },
    ],
  );
  if (input.assign) {
    await notify({
      role: "ssp",
      departmentIds,
      measure: created.measure,
      message: `Вам призначено показник №${displayNumber(created.measure)}.`,
      excludeProfileId: actor.id,
    });
  }
  return created.measure;
}

export async function createPerformanceMeasuresBulk(
  actor: PerformanceActor,
  access: PerformanceAccess,
  year: number,
  rows: MeasureDraftInput[],
) {
  if (rows.length === 0) throw new PerformanceError("Додайте хоча б один рядок.");
  for (const row of rows) {
    if (!row.groupId && !(row.newGroupTitle ?? "").trim()) {
      throw new PerformanceError("Вкажіть групу заходів.");
    }
    if (row.assign) assertAssignable(row);
    await assertActiveDepartments(row.departmentIds);
  }
  const ids: string[] = [];
  for (const row of rows) {
    const measure = await createPerformanceMeasure(actor, access, year, row);
    ids.push(measure.id);
  }
  return ids;
}

export async function updatePerformanceDraft(
  actor: PerformanceActor,
  access: PerformanceAccess,
  measureId: string,
  expectedUpdatedAt: number,
  input: MeasureDraftInput,
) {
  if (!hasPerformanceRole(access, "editor")) {
    throw new PerformanceError("Редагувати чернетку можуть редактор і адміністратор.");
  }
  const measure = await loadMeasure(measureId);
  assertFolderOpen(measure.group.folder);
  if (measure.status !== "draft") {
    throw new PerformanceError("Після призначення первинні поля змінюються лише доповненням.");
  }
  assertFresh(measure, expectedUpdatedAt);
  const departmentIds = await assertActiveDepartments(input.departmentIds);
  if (input.assign) assertAssignable({ ...input, departmentIds });
  const status: PerformanceMeasureStatus = input.assign ? "in_progress" : "draft";
  if (input.assign) assertPerformanceTransition(measure.status, status);

  const next = await db.$transaction(async (tx) => {
    const current = await tx.performanceMeasure.findUnique({ where: { id: measure.id } });
    if (!current || current.updatedAt.getTime() !== expectedUpdatedAt || current.status !== "draft") {
      throw new PerformanceError("Захід змінено іншим користувачем. Оновіть сторінку та повторіть дію.");
    }
    await tx.performanceMeasureDepartment.deleteMany({ where: { measureId: measure.id } });
    const updated = await tx.performanceMeasure.updateMany({
      where: { id: measure.id, updatedAt: current.updatedAt, status: "draft" },
      data: {
        activityText: input.activityText.trim(),
        criteriaText: input.criteriaText.trim(),
        status,
      },
    });
    if (updated.count !== 1) {
      throw new PerformanceError("Захід змінено іншим користувачем. Оновіть сторінку та повторіть дію.");
    }
    if (departmentIds.length > 0) {
      await tx.performanceMeasureDepartment.createMany({
        data: departmentIds.map((departmentId) => ({ measureId: measure.id, departmentId })),
      });
    }
    const bundle = await tx.performanceMeasure.findUnique({ where: { id: measure.id }, include: measureInclude });
    if (!bundle) throw new PerformanceError("Захід не знайдено.");
    return bundle;
  });

  await audit(
    actor,
    input.assign ? "performance.measure_assigned" : "performance.measure_updated",
    "performance_measure",
    next.id,
    input.assign
      ? `Показник №${displayNumber(next)} передано в роботу.`
      : `Оновлено чернетку показника №${displayNumber(next)}.`,
    [
      { field: "status", before: performanceStatusLabel("draft"), after: performanceStatusLabel(next.status) },
      { field: "activityText", before: measure.activityText, after: next.activityText },
      { field: "criteriaText", before: measure.criteriaText, after: next.criteriaText },
      {
        field: "departments",
        before: measure.departments.map((item) => item.department.name).join(", "),
        after: next.departments.map((item) => item.department.name).join(", "),
      },
    ],
  );
  if (input.assign) {
    await notify({
      role: "ssp",
      departmentIds,
      measure: next,
      message: `Вам призначено показник №${displayNumber(next)}.`,
      excludeProfileId: actor.id,
    });
  }
  return next;
}

export async function supplementPerformanceField(
  actor: PerformanceActor,
  access: PerformanceAccess,
  measureId: string,
  expectedUpdatedAt: number,
  fieldKey: "activityText" | "criteriaText",
  content: string,
  changeReason: string,
) {
  if (!hasPerformanceRole(access, "editor")) {
    throw new PerformanceError("Доповнювати первинні поля можуть редактор і адміністратор.");
  }
  const text = content.replace(/\s+/g, " ").trim();
  const reason = changeReason.replace(/\s+/g, " ").trim();
  if (!text) throw new PerformanceError("Вкажіть текст доповнення.");
  if (!reason) throw new PerformanceError("Вкажіть причину змін.");
  const measure = await loadMeasure(measureId);
  assertFolderOpen(measure.group.folder);
  if (measure.status === "draft") {
    throw new PerformanceError("Чернетку змінюють звичайним збереженням.");
  }
  assertFresh(measure, expectedUpdatedAt);
  await db.$transaction(async (tx) => {
    const current = await tx.performanceMeasure.findUnique({ where: { id: measure.id } });
    if (!current || current.updatedAt.getTime() !== expectedUpdatedAt) {
      throw new PerformanceError("Захід змінено іншим користувачем. Оновіть сторінку та повторіть дію.");
    }
    await tx.performanceFieldRevision.create({
      data: {
        measureId: measure.id,
        fieldKey,
        content: text,
        changeReason: reason,
        createdById: actor.id,
      },
    });
    await tx.performanceMeasure.update({
      where: { id: measure.id },
      data: { updatedAt: new Date() },
    });
  });
  await audit(
    actor,
    "performance.measure_supplemented",
    "performance_measure",
    measure.id,
    `Доповнено показник №${displayNumber(measure)}.`,
    [{ field: fieldKey, before: null, after: text }, { field: "changeReason", before: null, after: reason }],
  );
}

export async function savePerformanceResult(
  actor: PerformanceActor,
  access: PerformanceAccess,
  measureId: string,
  expectedUpdatedAt: number,
  executionState: string,
  conclusion: string,
  submit: boolean,
) {
  if (!hasPerformanceRole(access, "ssp")) {
    throw new PerformanceError("Результати вносить відповідальний або адміністратор.");
  }
  const measure = await loadMeasure(measureId);
  assertFolderOpen(measure.group.folder);
  if (!sharesPerformanceDepartment(access, departmentIdsOf(measure))) {
    throw new PerformanceError("Захід не призначено вашому підрозділу.");
  }
  if (!resultFieldsEditable(measure.status)) {
    throw new PerformanceError("Результати зараз недоступні для редагування.");
  }
  const execution = executionState.trim();
  const conclusionText = conclusion.trim();
  if (submit && (!execution || !conclusionText)) {
    throw new PerformanceError("Заповніть стан виконання та висновок.");
  }
  let nextStatus: PerformanceMeasureStatus = measure.status;
  if (submit) nextStatus = "manager_review";
  else if (measure.status === "published") nextStatus = "in_progress";
  if (nextStatus !== measure.status) assertPerformanceTransition(measure.status, nextStatus);

  const next = await commitMeasure(measure, expectedUpdatedAt, {
    executionState: execution,
    conclusion: conclusionText,
    status: nextStatus,
    submittedAt: submit ? new Date() : measure.submittedAt,
  }, async (tx) => {
    if (!submit) return;
    if (execution !== measure.executionState) {
      await tx.performanceFieldRevision.create({
        data: {
          measureId: measure.id,
          fieldKey: "executionState",
          content: execution,
          changeReason: "Надіслано на погодження",
          createdById: actor.id,
        },
      });
    }
    if (conclusionText !== measure.conclusion) {
      await tx.performanceFieldRevision.create({
        data: {
          measureId: measure.id,
          fieldKey: "conclusion",
          content: conclusionText,
          changeReason: "Надіслано на погодження",
          createdById: actor.id,
        },
      });
    }
  });

  await audit(
    actor,
    submit ? "performance.submitted_manager" : "performance.result_saved",
    "performance_measure",
    next.id,
    submit
      ? `Результати показника №${displayNumber(next)} надіслано на погодження.`
      : `Збережено проміжні результати показника №${displayNumber(next)}.`,
    [
      { field: "status", before: performanceStatusLabel(measure.status), after: performanceStatusLabel(next.status) },
      { field: "executionState", before: measure.executionState, after: next.executionState },
      { field: "conclusion", before: measure.conclusion, after: next.conclusion },
    ],
  );
  if (submit) {
    await notify({
      role: "manager",
      departmentIds: departmentIdsOf(next),
      measure: next,
      message: `Показник №${displayNumber(next)} надіслано на погодження.`,
      excludeProfileId: actor.id,
    });
  }
  return next;
}

export async function reviewPerformanceByManager(
  actor: PerformanceActor,
  access: PerformanceAccess,
  measureId: string,
  expectedUpdatedAt: number,
  approve: boolean,
  comment: string,
) {
  if (!hasPerformanceRole(access, "manager")) {
    throw new PerformanceError("Погоджувати результати може керівник або адміністратор.");
  }
  const measure = await loadMeasure(measureId);
  assertFolderOpen(measure.group.folder);
  if (measure.status !== "manager_review") {
    throw new PerformanceError("Захід не очікує погодження керівника.");
  }
  if (!sharesPerformanceDepartment(access, departmentIdsOf(measure))) {
    throw new PerformanceError("Захід не призначено вашому підрозділу.");
  }
  const note = comment.trim();
  if (!approve && !note) throw new PerformanceError("Коментар керівника обов’язковий.");
  const nextStatus: PerformanceMeasureStatus = approve ? "analyst_review" : "revision";
  assertPerformanceTransition(measure.status, nextStatus);
  const next = await commitMeasure(measure, expectedUpdatedAt, {
    status: nextStatus,
    managerComment: approve ? measure.managerComment : note,
  });
  await audit(
    actor,
    approve ? "performance.manager_approved" : "performance.manager_returned",
    "performance_measure",
    next.id,
    approve
      ? `Керівник погодив показник №${displayNumber(next)}.`
      : `Керівник повернув показник №${displayNumber(next)} на доопрацювання.`,
    [
      { field: "status", before: performanceStatusLabel(measure.status), after: performanceStatusLabel(next.status) },
      { field: "managerComment", before: measure.managerComment, after: approve ? measure.managerComment : note },
    ],
  );
  if (approve) {
    await notify({
      role: "analyst",
      measure: next,
      message: `Показник №${displayNumber(next)} передано на верифікацію.`,
      excludeProfileId: actor.id,
    });
  } else {
    await notify({
      role: "ssp",
      departmentIds: departmentIdsOf(next),
      measure: next,
      message: `Показник №${displayNumber(next)} повернуто на доопрацювання.`,
      excludeProfileId: actor.id,
    });
  }
  return next;
}

export async function reviewPerformanceByAnalyst(
  actor: PerformanceActor,
  access: PerformanceAccess,
  measureId: string,
  expectedUpdatedAt: number,
  approve: boolean,
  comment: string,
) {
  if (!hasPerformanceRole(access, "analyst")) {
    throw new PerformanceError("Верифікувати результати може аналітик або адміністратор.");
  }
  const measure = await loadMeasure(measureId);
  assertFolderOpen(measure.group.folder);
  if (measure.status !== "analyst_review") {
    throw new PerformanceError("Захід не очікує верифікації.");
  }
  const note = comment.trim();
  if (!approve && !note) throw new PerformanceError("Коментар аналітика обов’язковий.");
  const nextStatus: PerformanceMeasureStatus = approve ? "published" : "revision";
  assertPerformanceTransition(measure.status, nextStatus);
  const verifiedAt = new Date();
  const next = await commitMeasure(
    measure,
    expectedUpdatedAt,
    approve
      ? {
          status: nextStatus,
          verifiedAt,
          publishedExecutionState: measure.executionState,
          publishedConclusion: measure.conclusion,
          publishedAt: verifiedAt,
        }
      : { status: nextStatus, analystComment: note },
    async (tx) => {
      if (!approve) return;
      await tx.performanceMeasure.update({
        where: { id: measure.id },
        data: { verifiedById: actor.id },
      });
      await tx.performanceResultEdition.create({
        data: {
          measureId: measure.id,
          executionState: measure.executionState,
          conclusion: measure.conclusion,
          verifiedAt,
          verifiedById: actor.id,
        },
      });
    },
  );
  await audit(
    actor,
    approve ? "performance.verified" : "performance.analyst_returned",
    "performance_measure",
    next.id,
    approve
      ? `Аналітик верифікував показник №${displayNumber(next)}.`
      : `Аналітик повернув показник №${displayNumber(next)} на доопрацювання.`,
    [
      { field: "status", before: performanceStatusLabel(measure.status), after: performanceStatusLabel(next.status) },
      {
        field: "analystComment",
        before: measure.analystComment,
        after: approve ? measure.analystComment : note,
      },
      ...(approve
        ? [
            { field: "publishedExecutionState", before: measure.publishedExecutionState, after: next.publishedExecutionState },
            { field: "publishedConclusion", before: measure.publishedConclusion, after: next.publishedConclusion },
          ]
        : []),
    ],
  );
  await notify({
    role: "ssp",
    departmentIds: departmentIdsOf(next),
    measure: next,
    message: approve
      ? `Показник №${displayNumber(next)} верифіковано.`
      : `Показник №${displayNumber(next)} повернуто на доопрацювання.`,
    excludeProfileId: actor.id,
  });
  if (approve) {
    await notify({
      role: "manager",
      departmentIds: departmentIdsOf(next),
      measure: next,
      message: `Показник №${displayNumber(next)} верифіковано.`,
      excludeProfileId: actor.id,
    });
  }
  return next;
}

export async function archivePerformanceFolder(actor: PerformanceActor, access: PerformanceAccess, year: number) {
  await ready();
  if (!hasPerformanceRole(access, "editor")) {
    throw new PerformanceError("Архівувати річну папку можуть редактор і адміністратор.");
  }
  const folder = await db.performanceYearFolder.findUnique({ where: { year } });
  if (!folder) throw new PerformanceError("Річну папку не знайдено.");
  if (folder.archivedAt) throw new PerformanceError("Папку вже архівовано.");
  const open = await db.performanceMeasure.count({
    where: { group: { folderId: folder.id }, status: { not: "published" } },
  });
  if (open > 0) {
    throw new PerformanceError("Архівування доступне, коли всі заходи верифіковано і немає незавершеного циклу.");
  }
  const updated = await db.performanceYearFolder.update({
    where: { id: folder.id },
    data: { archivedAt: new Date() },
  });
  await audit(actor, "performance.folder_archived", "performance_year_folder", folder.id, `Архівовано річну папку ${year}.`, [
    { field: "archivedAt", before: null, after: updated.archivedAt?.toISOString() ?? null },
  ]);
  return updated;
}

async function assertDeleteConfirmed(confirmed: boolean) {
  if (!confirmed) throw new PerformanceError("Підтвердіть видалення.");
}

export async function deletePerformanceMeasure(
  actor: PerformanceActor,
  access: PerformanceAccess,
  measureId: string,
  confirmed: boolean,
) {
  const measure = await loadMeasure(measureId);
  assertFolderOpen(measure.group.folder);
  if (measure.status === "draft" && hasPerformanceRole(access, "editor")) {
    await db.performanceMeasure.delete({ where: { id: measure.id } });
  } else if (access.isAdmin) {
    await assertDeleteConfirmed(confirmed);
    await db.performanceMeasure.delete({ where: { id: measure.id } });
  } else {
    throw new PerformanceError("Видалити можна лише чернетку.");
  }
  await audit(
    actor,
    "performance.measure_deleted",
    "performance_measure",
    measure.id,
    `Видалено показник №${displayNumber(measure)}.`,
    [{ field: "activityText", before: measure.activityText, after: null }],
  );
}

export async function deletePerformanceGroup(
  actor: PerformanceActor,
  access: PerformanceAccess,
  groupId: string,
  confirmed: boolean,
) {
  await ready();
  const group = await db.performanceMeasureGroup.findUnique({
    where: { id: groupId },
    include: { folder: true, measures: { select: { status: true } } },
  });
  if (!group) throw new PerformanceError("Групу заходів не знайдено.");
  assertFolderOpen(group.folder);
  const onlyDrafts = group.measures.every((measure) => measure.status === "draft");
  if (access.isAdmin) {
    if (group.measures.length > 0) await assertDeleteConfirmed(confirmed);
  } else if (hasPerformanceRole(access, "editor") && onlyDrafts) {
    // Чернетки та порожня група.
  } else {
    throw new PerformanceError("Видаляти групу із заходами в роботі може лише адміністратор.");
  }
  await db.performanceMeasureGroup.delete({ where: { id: group.id } });
  await audit(actor, "performance.group_deleted", "performance_group", group.id, `Видалено групу «${group.title}».`, [
    { field: "title", before: group.title, after: null },
  ]);
}

export async function deletePerformanceFolder(
  actor: PerformanceActor,
  access: PerformanceAccess,
  year: number,
  confirmed: boolean,
) {
  await ready();
  if (!access.isAdmin) throw new PerformanceError("Видаляти річну папку може лише адміністратор.");
  await assertDeleteConfirmed(confirmed);
  const folder = await db.performanceYearFolder.findUnique({ where: { year } });
  if (!folder) throw new PerformanceError("Річну папку не знайдено.");
  await db.performanceYearFolder.delete({ where: { id: folder.id } });
  await audit(actor, "performance.folder_deleted", "performance_year_folder", folder.id, `Видалено річну папку ${year}.`, [
    { field: "year", before: year, after: null },
  ]);
}

export async function markPerformanceNoticesRead(profileId: string, measureId: string) {
  await ready();
  await db.performanceNotice.updateMany({
    where: { profileId, measureId, readAt: null },
    data: { readAt: new Date() },
  });
}
