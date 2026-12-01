import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

function loadEnv() {
  try {
    const text = readFileSync(new URL("../.env", import.meta.url), "utf8");
    for (const line of text.split("\n")) {
      const match = line.match(/^([^#=\s]+)\s*=\s*(.*)$/);
      if (!match || process.env[match[1]]) continue;
      process.env[match[1]] = match[2].replace(/^["']|["']$/g, "");
    }
  } catch {
    // Тест без локальної бази просто завершується.
  }
}

loadEnv();

test("спільний цикл показника для кількох ССП не публікує неверифіковані результати", async () => {
  if (!process.env.DATABASE_URL) return;
  const { db } = await import("../lib/db");
  const { PerformanceError } = await import("../lib/performance/errors");
  const { loadPerformanceAccess } = await import("../lib/performance/access");
  const service = await import("../lib/performance/service");
  const { calendarYearInKyiv } = await import("../lib/performance/labels");

  const stamp = Date.now();
  const year = Math.min(calendarYearInKyiv() - 1, 2024);
  const passwordHash = "test-hash";
  const editor = await db.profile.create({
    data: { email: `perf-editor-${stamp}@test.local`, passwordHash, fullName: "Редактор тесту", mustChangePassword: false },
  });
  const sspA = await db.profile.create({
    data: { email: `perf-ssp-a-${stamp}@test.local`, passwordHash, fullName: "Відповідальний А", mustChangePassword: false },
  });
  const sspB = await db.profile.create({
    data: { email: `perf-ssp-b-${stamp}@test.local`, passwordHash, fullName: "Відповідальний Б", mustChangePassword: false },
  });
  const outsider = await db.profile.create({
    data: { email: `perf-ssp-c-${stamp}@test.local`, passwordHash, fullName: "Чужий ССП", mustChangePassword: false },
  });
  const manager = await db.profile.create({
    data: { email: `perf-manager-${stamp}@test.local`, passwordHash, fullName: "Керівник тесту", mustChangePassword: false },
  });
  const analyst = await db.profile.create({
    data: { email: `perf-analyst-${stamp}@test.local`, passwordHash, fullName: "Аналітик тесту", mustChangePassword: false },
  });
  const deptA = await db.department.create({ data: { name: `Тест ССП А ${stamp}` } });
  const deptB = await db.department.create({ data: { name: `Тест ССП Б ${stamp}` } });
  const deptC = await db.department.create({ data: { name: `Тест ССП В ${stamp}` } });
  await db.departmentMember.createMany({
    data: [
      { departmentId: deptA.id, profileId: sspA.id },
      { departmentId: deptB.id, profileId: sspB.id },
      { departmentId: deptA.id, profileId: manager.id },
      { departmentId: deptC.id, profileId: outsider.id },
    ],
  });
  await db.profileReportingRole.createMany({
    data: [
      { profileId: editor.id, reportingType: "performance_indicators", role: "editor" },
      { profileId: sspA.id, reportingType: "performance_indicators", role: "ssp" },
      { profileId: sspB.id, reportingType: "performance_indicators", role: "ssp" },
      { profileId: outsider.id, reportingType: "performance_indicators", role: "ssp" },
      { profileId: manager.id, reportingType: "performance_indicators", role: "manager" },
      { profileId: analyst.id, reportingType: "performance_indicators", role: "analyst" },
    ],
  });

  const actor = (profile: { id: string; email: string; fullName: string | null }, role: string) => ({
    id: profile.id,
    email: profile.email,
    fullName: profile.fullName ?? "",
    role,
  });
  const editorAccess = await loadPerformanceAccess(editor.id, false);
  const sspAAccess = await loadPerformanceAccess(sspA.id, false);
  const sspBAccess = await loadPerformanceAccess(sspB.id, false);
  const outsiderAccess = await loadPerformanceAccess(outsider.id, false);
  const managerAccess = await loadPerformanceAccess(manager.id, false);
  const analystAccess = await loadPerformanceAccess(analyst.id, false);
  const adminAccess = await loadPerformanceAccess(editor.id, true);

  try {
    await db.performanceYearFolder.deleteMany({ where: { year } });
    const folder = await service.createPerformanceFolder(actor(editor, "editor"), editorAccess, year);
    await assert.rejects(
      () => service.createPerformanceFolder(actor(editor, "editor"), editorAccess, year),
      (error: unknown) => error instanceof PerformanceError && /існує/.test(error.message),
    );
    await assert.rejects(
      () => service.createPerformanceFolder(actor(editor, "editor"), editorAccess, calendarYearInKyiv() + 1),
      PerformanceError,
    );

    const first = await service.createPerformanceMeasure(actor(editor, "editor"), editorAccess, year, {
      newGroupTitle: "Група заходів №1",
      activityText: "Захід А",
      criteriaText: "Критерій А",
      departmentIds: [deptA.id, deptB.id],
      assign: true,
    });
    const second = await service.createPerformanceMeasure(actor(editor, "editor"), editorAccess, year, {
      groupId: first.groupId,
      activityText: "Захід Б",
      criteriaText: "Критерій Б",
      departmentIds: [deptA.id],
      assign: false,
    });
    assert.equal(first.position, 1);
    assert.equal(second.position, 2);
    assert.equal(first.departments.length, 2);
    assert.equal(first.status, "in_progress");
    assert.equal(second.status, "draft");

    await assert.rejects(
      () =>
        service.updatePerformanceDraft(actor(editor, "editor"), editorAccess, first.id, first.updatedAt.getTime(), {
          groupId: first.groupId,
          activityText: "Захід А",
          criteriaText: "Критерій А",
          departmentIds: [deptA.id],
          assign: false,
        }),
      PerformanceError,
    );

    await assert.rejects(
      () =>
        service.savePerformanceResult(
          actor(outsider, "ssp"),
          outsiderAccess,
          first.id,
          first.updatedAt.getTime(),
          "чуже",
          "чуже",
          false,
        ),
      PerformanceError,
    );

    const saved = await service.savePerformanceResult(
      actor(sspA, "ssp"),
      sspAAccess,
      first.id,
      first.updatedAt.getTime(),
      "Проміжний стан",
      "",
      false,
    );
    assert.equal(saved.status, "in_progress");
    await assert.rejects(
      () =>
        service.savePerformanceResult(
          actor(sspB, "ssp"),
          sspBAccess,
          first.id,
          saved.updatedAt.getTime() - 1,
          "Інший стан",
          "Висновок",
          true,
        ),
      PerformanceError,
    );
    const submitted = await service.savePerformanceResult(
      actor(sspB, "ssp"),
      sspBAccess,
      first.id,
      saved.updatedAt.getTime(),
      "Спільний стан",
      "Спільний висновок",
      true,
    );
    assert.equal(submitted.status, "manager_review");
    assert.equal(submitted.executionState, "Спільний стан");
    assert.equal(submitted.publishedExecutionState, "");

    const returned = await service.reviewPerformanceByManager(
      actor(manager, "manager"),
      managerAccess,
      first.id,
      submitted.updatedAt.getTime(),
      false,
      "Потрібно уточнити",
    );
    assert.equal(returned.status, "revision");
    assert.equal(returned.managerComment, "Потрібно уточнити");

    const resubmitted = await service.savePerformanceResult(
      actor(sspA, "ssp"),
      sspAAccess,
      first.id,
      returned.updatedAt.getTime(),
      "Уточнений стан",
      "Уточнений висновок",
      true,
    );
    const approved = await service.reviewPerformanceByManager(
      actor(manager, "manager"),
      managerAccess,
      first.id,
      resubmitted.updatedAt.getTime(),
      true,
      "",
    );
    assert.equal(approved.status, "analyst_review");
    assert.equal(approved.publishedExecutionState, "");

    const verified = await service.reviewPerformanceByAnalyst(
      actor(analyst, "analyst"),
      analystAccess,
      first.id,
      approved.updatedAt.getTime(),
      true,
      "",
    );
    assert.equal(verified.status, "published");
    assert.equal(verified.publishedExecutionState, "Уточнений стан");
    assert.equal(verified.verifiedById, analyst.id);

    const rework = await service.savePerformanceResult(
      actor(sspA, "ssp"),
      sspAAccess,
      first.id,
      verified.updatedAt.getTime(),
      "Нова робоча редакція",
      "Новий висновок",
      false,
    );
    assert.equal(rework.status, "in_progress");
    assert.equal(rework.publishedExecutionState, "Уточнений стан");
    assert.equal(rework.executionState, "Нова робоча редакція");

    await assert.rejects(
      () => service.archivePerformanceFolder(actor(editor, "editor"), editorAccess, year),
      PerformanceError,
    );

    const resubmittedAgain = await service.savePerformanceResult(
      actor(sspB, "ssp"),
      sspBAccess,
      first.id,
      rework.updatedAt.getTime(),
      "Нова робоча редакція",
      "Новий висновок",
      true,
    );
    const approvedAgain = await service.reviewPerformanceByManager(
      actor(manager, "manager"),
      managerAccess,
      first.id,
      resubmittedAgain.updatedAt.getTime(),
      true,
      "",
    );
    const verifiedAgain = await service.reviewPerformanceByAnalyst(
      actor(analyst, "analyst"),
      analystAccess,
      first.id,
      approvedAgain.updatedAt.getTime(),
      true,
      "",
    );
    assert.equal(verifiedAgain.publishedExecutionState, "Нова робоча редакція");
    const editions = await db.performanceResultEdition.count({ where: { measureId: first.id } });
    assert.equal(editions, 2);

    await service.supplementPerformanceField(
      actor(editor, "editor"),
      editorAccess,
      first.id,
      verifiedAgain.updatedAt.getTime(),
      "activityText",
      "Доповнення до заходу",
      "Уточнення формулювання",
    );
    const afterSupplement = await db.performanceMeasure.findUnique({ where: { id: first.id } });
    assert.equal(afterSupplement?.activityText, "Захід А");
    assert.equal(afterSupplement?.status, "published");

    const draftUpdated = await service.updatePerformanceDraft(
      actor(editor, "editor"),
      editorAccess,
      second.id,
      second.updatedAt.getTime(),
      {
        groupId: second.groupId,
        activityText: "Захід Б готовий",
        criteriaText: "Критерій Б",
        departmentIds: [deptA.id],
        assign: true,
      },
    );
    assert.equal(draftUpdated.status, "in_progress");
    const approvedDraft = await service.reviewPerformanceByManager(
      actor(manager, "manager"),
      managerAccess,
      draftUpdated.id,
      (
        await service.savePerformanceResult(
          actor(sspA, "ssp"),
          sspAAccess,
          draftUpdated.id,
          draftUpdated.updatedAt.getTime(),
          "Стан Б",
          "Висновок Б",
          true,
        )
      ).updatedAt.getTime(),
      true,
      "",
    );
    await service.reviewPerformanceByAnalyst(
      actor(analyst, "analyst"),
      analystAccess,
      draftUpdated.id,
      approvedDraft.updatedAt.getTime(),
      true,
      "",
    );

    await service.archivePerformanceFolder(actor(editor, "editor"), editorAccess, year);
    await assert.rejects(
      () =>
        service.savePerformanceResult(
          actor(sspA, "ssp"),
          sspAAccess,
          first.id,
          verifiedAgain.updatedAt.getTime(),
          "Після архіву",
          "Після архіву",
          false,
        ),
      PerformanceError,
    );

    const notices = await db.performanceNotice.count({ where: { measureId: first.id } });
    assert.ok(notices > 0);
    const publicRow = await db.performanceMeasure.findUnique({ where: { id: first.id } });
    assert.equal(publicRow?.publishedConclusion, "Новий висновок");
    assert.notEqual(publicRow?.managerComment, "");

    await service.deletePerformanceFolder(actor(editor, "admin"), adminAccess, year, true);
    assert.equal(await db.performanceYearFolder.findUnique({ where: { id: folder.id } }), null);
    const auditRows = await db.auditLog.count({
      where: { reportingType: "performance_indicators", entityId: first.id },
    });
    assert.ok(auditRows > 0);
  } finally {
    await db.performanceYearFolder.deleteMany({ where: { year } });
    await db.auditLog.deleteMany({ where: { actorEmail: { contains: `-${stamp}@test.local` } } });
    await db.profile.deleteMany({ where: { email: { contains: `-${stamp}@test.local` } } });
    await db.department.deleteMany({ where: { name: { contains: String(stamp) } } });
  }
});
