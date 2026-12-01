"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { requireAuth, requireReportingAccess } from "@/lib/auth/session";
import { loadPerformanceAccess } from "@/lib/performance/access";
import { PerformanceError } from "@/lib/performance/errors";
import { parseDepartmentIds } from "@/lib/performance/labels";
import {
  archivePerformanceFolder,
  createPerformanceFolder,
  createPerformanceGroup,
  createPerformanceMeasure,
  createPerformanceMeasuresBulk,
  deletePerformanceFolder,
  deletePerformanceGroup,
  deletePerformanceMeasure,
  reviewPerformanceByAnalyst,
  reviewPerformanceByManager,
  savePerformanceResult,
  supplementPerformanceField,
  updatePerformanceDraft,
  type PerformanceActor,
} from "@/lib/performance/service";
import { PERFORMANCE_INDICATORS, type OperationalRole } from "@/lib/reporting/catalog";

function actorFrom(profile: { id: string; email: string; fullName: string | null }, role: string): PerformanceActor {
  return { id: profile.id, email: profile.email, fullName: profile.fullName ?? "", role };
}

function fail(path: string, error: unknown): never {
  const message = error instanceof PerformanceError ? error.message : "Не вдалося виконати дію.";
  const [pathname, existing] = path.split("?");
  const params = new URLSearchParams(existing ?? "");
  params.set("error", message);
  redirect(`${pathname}?${params.toString()}`);
}

function finish(path: string) {
  revalidatePath("/performance", "layout");
  revalidatePath("/dashboard");
  revalidatePath("/reports", "layout");
  revalidatePath("/public", "layout");
  redirect(path);
}

async function editorGate(roleSegment: string) {
  const role: OperationalRole = "editor";
  const profile =
    roleSegment === "admin"
      ? await requireAuth()
      : await requireReportingAccess(PERFORMANCE_INDICATORS, role);
  if (roleSegment === "admin" && !profile.roles.includes("admin")) redirect("/dashboard");
  if (roleSegment !== "admin" && roleSegment !== "editor") redirect("/dashboard");
  const access = await loadPerformanceAccess(profile.id, profile.roles.includes("admin"));
  return { profile, access, actor: actorFrom(profile, roleSegment === "admin" ? "admin" : "editor") };
}

export async function createYearFolderAction(formData: FormData) {
  const role = String(formData.get("role") ?? "editor");
  const back = `/performance/${role}`;
  try {
    const { actor, access } = await editorGate(role);
    const year = Number(formData.get("year"));
    await createPerformanceFolder(actor, access, year);
    finish(`/performance/${role}/years/${year}`);
  } catch (error) {
    if (error instanceof PerformanceError) fail(back, error);
    throw error;
  }
}

export async function createGroupAction(formData: FormData) {
  const role = String(formData.get("role") ?? "editor");
  const year = Number(formData.get("year"));
  const back = `/performance/${role}/years/${year}`;
  try {
    const { actor, access } = await editorGate(role);
    await createPerformanceGroup(actor, access, year, String(formData.get("title") ?? ""));
    finish(back);
  } catch (error) {
    if (error instanceof PerformanceError) fail(back, error);
    throw error;
  }
}

function draftInput(formData: FormData) {
  return {
    groupId: String(formData.get("group_id") ?? ""),
    newGroupTitle: String(formData.get("new_group") ?? ""),
    activityText: String(formData.get("activity") ?? ""),
    criteriaText: String(formData.get("criteria") ?? ""),
    departmentIds: parseDepartmentIds(String(formData.get("ssp_department_ids") ?? "[]")),
    assign: String(formData.get("intent") ?? "") === "assign",
  };
}

export async function saveMeasureAction(formData: FormData) {
  const role = String(formData.get("role") ?? "editor");
  const year = Number(formData.get("year"));
  const measureId = String(formData.get("measure_id") ?? "");
  const back = measureId
    ? `/performance/${role}/years/${year}/measures/${measureId}`
    : `/performance/${role}/years/${year}/new`;
  try {
    const { actor, access } = await editorGate(role);
    const input = draftInput(formData);
    if (measureId) {
      await updatePerformanceDraft(actor, access, measureId, Number(formData.get("expected_updated_at")), input);
      finish(`/performance/${role}/years/${year}/measures/${measureId}`);
    }
    const created = await createPerformanceMeasure(actor, access, year, input);
    finish(`/performance/${role}/years/${year}/measures/${created.id}`);
  } catch (error) {
    if (error instanceof PerformanceError) fail(back, error);
    throw error;
  }
}

export async function saveBulkMeasuresAction(formData: FormData) {
  const role = String(formData.get("role") ?? "editor");
  const year = Number(formData.get("year"));
  const back = `/performance/${role}/years/${year}/bulk`;
  try {
    const { actor, access } = await editorGate(role);
    const assign = String(formData.get("intent") ?? "") === "assign";
    const keys = formData.getAll("row_key").map(String);
    const rows = keys.map((key) => ({
      groupId: String(formData.get(`group_${key}`) ?? ""),
      newGroupTitle: String(formData.get(`new_group_${key}`) ?? ""),
      activityText: String(formData.get(`activity_${key}`) ?? ""),
      criteriaText: String(formData.get(`criteria_${key}`) ?? ""),
      departmentIds: parseDepartmentIds(String(formData.get(`ssp_${key}`) ?? "[]")),
      assign,
    }));
    await createPerformanceMeasuresBulk(actor, access, year, rows);
    finish(`/performance/${role}/years/${year}`);
  } catch (error) {
    if (error instanceof PerformanceError) fail(back, error);
    throw error;
  }
}

export async function supplementMeasureAction(formData: FormData) {
  const role = String(formData.get("role") ?? "editor");
  const year = Number(formData.get("year"));
  const measureId = String(formData.get("measure_id") ?? "");
  const back = `/performance/${role}/years/${year}/measures/${measureId}`;
  try {
    const { actor, access } = await editorGate(role);
    const field = String(formData.get("field") ?? "");
    if (field !== "activityText" && field !== "criteriaText") {
      throw new PerformanceError("Це поле не можна доповнити.");
    }
    await supplementPerformanceField(
      actor,
      access,
      measureId,
      Number(formData.get("expected_updated_at")),
      field,
      String(formData.get("content") ?? ""),
      String(formData.get("reason") ?? ""),
    );
    finish(back);
  } catch (error) {
    if (error instanceof PerformanceError) fail(back, error);
    throw error;
  }
}

export async function saveResultAction(formData: FormData) {
  const year = Number(formData.get("year"));
  const measureId = String(formData.get("measure_id") ?? "");
  const back = `/performance/ssp/years/${year}/measures/${measureId}`;
  try {
    const profile = await requireReportingAccess(PERFORMANCE_INDICATORS, "ssp");
    const access = await loadPerformanceAccess(profile.id, profile.roles.includes("admin"));
    await savePerformanceResult(
      actorFrom(profile, "ssp"),
      access,
      measureId,
      Number(formData.get("expected_updated_at")),
      String(formData.get("execution") ?? ""),
      String(formData.get("conclusion") ?? ""),
      String(formData.get("intent") ?? "") === "submit",
    );
    finish(back);
  } catch (error) {
    if (error instanceof PerformanceError) fail(back, error);
    throw error;
  }
}

export async function managerReviewAction(formData: FormData) {
  const year = Number(formData.get("year"));
  const measureId = String(formData.get("measure_id") ?? "");
  const back = `/performance/manager/years/${year}/measures/${measureId}`;
  try {
    const profile = await requireReportingAccess(PERFORMANCE_INDICATORS, "manager");
    const access = await loadPerformanceAccess(profile.id, profile.roles.includes("admin"));
    await reviewPerformanceByManager(
      actorFrom(profile, "manager"),
      access,
      measureId,
      Number(formData.get("expected_updated_at")),
      String(formData.get("intent") ?? "") === "approve",
      String(formData.get("comment") ?? ""),
    );
    finish(back);
  } catch (error) {
    if (error instanceof PerformanceError) fail(back, error);
    throw error;
  }
}

export async function analystReviewAction(formData: FormData) {
  const year = Number(formData.get("year"));
  const measureId = String(formData.get("measure_id") ?? "");
  const back = `/performance/analyst/years/${year}/measures/${measureId}`;
  try {
    const profile = await requireReportingAccess(PERFORMANCE_INDICATORS, "analyst");
    const access = await loadPerformanceAccess(profile.id, profile.roles.includes("admin"));
    await reviewPerformanceByAnalyst(
      actorFrom(profile, "analyst"),
      access,
      measureId,
      Number(formData.get("expected_updated_at")),
      String(formData.get("intent") ?? "") === "approve",
      String(formData.get("comment") ?? ""),
    );
    finish(back);
  } catch (error) {
    if (error instanceof PerformanceError) fail(back, error);
    throw error;
  }
}

export async function archiveFolderAction(formData: FormData) {
  const role = String(formData.get("role") ?? "editor");
  const year = Number(formData.get("year"));
  const back = `/performance/${role}/years/${year}`;
  try {
    const { actor, access } = await editorGate(role);
    await archivePerformanceFolder(actor, access, year);
    finish(back);
  } catch (error) {
    if (error instanceof PerformanceError) fail(back, error);
    throw error;
  }
}

export async function deleteMeasureAction(formData: FormData) {
  const role = String(formData.get("role") ?? "editor");
  const year = Number(formData.get("year"));
  const measureId = String(formData.get("measure_id") ?? "");
  const back = `/performance/${role}/years/${year}/measures/${measureId}`;
  try {
    const { actor, access } = await editorGate(role);
    await deletePerformanceMeasure(actor, access, measureId, formData.get("confirm_delete") === "on");
    finish(`/performance/${role}/years/${year}`);
  } catch (error) {
    if (error instanceof PerformanceError) fail(back, error);
    throw error;
  }
}

export async function deleteGroupAction(formData: FormData) {
  const role = String(formData.get("role") ?? "editor");
  const year = Number(formData.get("year"));
  const back = `/performance/${role}/years/${year}`;
  try {
    const { actor, access } = await editorGate(role);
    await deletePerformanceGroup(actor, access, String(formData.get("group_id") ?? ""), formData.get("confirm_delete") === "on");
    finish(back);
  } catch (error) {
    if (error instanceof PerformanceError) fail(back, error);
    throw error;
  }
}

export async function deleteFolderAction(formData: FormData) {
  const year = Number(formData.get("year"));
  const back = `/performance/admin/years/${year}`;
  try {
    const profile = await requireAuth();
    if (!profile.roles.includes("admin")) redirect("/dashboard");
    const access = await loadPerformanceAccess(profile.id, true);
    await deletePerformanceFolder(actorFrom(profile, "admin"), access, year, formData.get("confirm_delete") === "on");
    finish("/performance/admin");
  } catch (error) {
    if (error instanceof PerformanceError) fail(back, error);
    throw error;
  }
}
