import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import {
  analystReviewAction,
  deleteMeasureAction,
  managerReviewAction,
  saveMeasureAction,
  saveResultAction,
  supplementMeasureAction,
} from "@/app/(portal)/performance/actions";
import { EditorFieldBarProvider, RecommendationFieldBlock } from "@/components/editor/recommendation-field-block";
import { PerformanceStatusBadge } from "@/components/performance/status-badge";
import { SspUnitMultiSelect } from "@/components/ssp-unit-multi-select";
import { SspUnitsDisplay } from "@/components/ssp-units-display";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getDepartments } from "@/lib/admin/departments-store";
import { requireAuth, requireReportingAccess } from "@/lib/auth/session";
import { loadPerformanceAccess } from "@/lib/performance/access";
import { performanceMeasureNumber } from "@/lib/performance/labels";
import { canOpenPerformanceMeasure, getPerformanceMeasureDetail } from "@/lib/performance/queries";
import { markPerformanceNoticesRead } from "@/lib/performance/service";
import { resultFieldsEditable } from "@/lib/performance/workflow";
import { PERFORMANCE_INDICATORS, isOperationalRole, type OperationalRole } from "@/lib/reporting/catalog";
import { cn } from "@/lib/utils";

const FIELD_LABEL: Record<string, string> = {
  activityText: "Заходи / напрями діяльності",
  criteriaText: "Критерії оцінки ефективності",
  executionState: "Стан виконання",
  conclusion: "Висновок",
};

export default async function PerformanceMeasurePage({
  params,
  searchParams,
}: {
  params: Promise<{ role: string; year: string; id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { role, year: yearRaw, id } = await params;
  const query = await searchParams;
  const year = Number(yearRaw);
  if (role !== "admin" && !isOperationalRole(role)) notFound();
  if (!Number.isInteger(year)) notFound();

  const profile =
    role === "admin" ? await requireAuth() : await requireReportingAccess(PERFORMANCE_INDICATORS, role);
  if (role === "admin" && !profile.roles.includes("admin")) redirect("/dashboard");
  const access = await loadPerformanceAccess(profile.id, profile.roles.includes("admin"));
  const measure = await getPerformanceMeasureDetail(id);
  if (!measure || measure.group.folder.year !== year) notFound();
  const workspaceRole: OperationalRole | "admin" = role === "admin" ? "admin" : role;
  if (!canOpenPerformanceMeasure(access, workspaceRole, measure)) notFound();
  await markPerformanceNoticesRead(profile.id, measure.id);

  const archived = measure.group.folder.archivedAt != null;
  const number = performanceMeasureNumber(measure.group.position, measure.position);
  const ssp = measure.departments.map((item) => item.department.name).join(" | ");
  const canEditDraft = !archived && measure.status === "draft" && (role === "editor" || role === "admin");
  const canSupplement = !archived && measure.status !== "draft" && (role === "editor" || role === "admin");
  const canEditResult =
    !archived &&
    resultFieldsEditable(measure.status) &&
    (role === "ssp" || role === "admin") &&
    (access.isAdmin || access.roles.has("ssp"));
  const canManage = !archived && measure.status === "manager_review" && (role === "manager" || role === "admin");
  const canAnalyze = !archived && measure.status === "analyst_review" && (role === "analyst" || role === "admin");
  const departments = canEditDraft
    ? (await getDepartments()).filter((item) => item.isActive).map((item) => ({ id: item.id, name: item.name }))
    : [];
  const back =
    role === "editor" || role === "admin" ? `/performance/${role}/years/${year}` : `/performance/${role}`;

  return (
    <EditorFieldBarProvider>
      <section className="mx-auto max-w-3xl space-y-6">
        {query.error ? <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{query.error}</p> : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={back} className={cn(buttonVariants({ variant: "outline" }))}>
            Назад
          </Link>
          <PerformanceStatusBadge status={measure.status} />
        </div>
        <h2 className="text-2xl font-semibold">Показник №{number}</h2>
        <p className="text-sm text-muted-foreground">
          {measure.group.position}. {measure.group.title}
          {archived ? " · архів" : ""}
        </p>

        {canEditDraft ? (
          <form action={saveMeasureAction} className="space-y-5">
            <input type="hidden" name="role" value={role} />
            <input type="hidden" name="year" value={year} />
            <input type="hidden" name="measure_id" value={measure.id} />
            <input type="hidden" name="expected_updated_at" value={measure.updatedAt.getTime()} />
            <input type="hidden" name="group_id" value={measure.groupId} />
            <RecommendationFieldBlock label="Заходи / напрями діяльності" htmlFor="activity" required>
              <Textarea id="activity" name="activity" rows={4} defaultValue={measure.activityText} />
            </RecommendationFieldBlock>
            <RecommendationFieldBlock label="Критерії оцінки ефективності" htmlFor="criteria" required>
              <Textarea id="criteria" name="criteria" rows={4} defaultValue={measure.criteriaText} />
            </RecommendationFieldBlock>
            <RecommendationFieldBlock label="Відповідальний підрозділ" htmlFor="ssp_unit" required>
              <SspUnitMultiSelect departments={departments} defaultSelectedIds={measure.departments.map((item) => item.departmentId)} />
            </RecommendationFieldBlock>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button type="submit" name="intent" value="draft" variant="outline" formNoValidate>
                Зберегти як чернетку
              </Button>
              <Button type="submit" name="intent" value="assign" className="bg-[#3a6fb8] hover:bg-[#2f5e9a]">
                Зберегти та призначити
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Заходи / напрями діяльності</p>
              <p className="mt-1 whitespace-pre-line">{measure.activityText || "—"}</p>
              {measure.revisions
                .filter((item) => item.fieldKey === "activityText")
                .map((item) => (
                  <p key={item.id} className="mt-2 whitespace-pre-line border-l-[5px] border-[#0069aa] pl-3">
                    {item.content}
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {item.createdAt.toLocaleString("uk-UA")} · {item.createdBy?.fullName || item.createdBy?.email || "—"} · {item.changeReason}
                    </span>
                  </p>
                ))}
            </div>
            <div>
              <p className="text-sm font-medium text-muted-foreground">Критерії оцінки ефективності</p>
              <p className="mt-1 whitespace-pre-line">{measure.criteriaText || "—"}</p>
              {measure.revisions
                .filter((item) => item.fieldKey === "criteriaText")
                .map((item) => (
                  <p key={item.id} className="mt-2 whitespace-pre-line border-l-[5px] border-[#0069aa] pl-3">
                    {item.content}
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {item.createdAt.toLocaleString("uk-UA")} · {item.createdBy?.fullName || item.createdBy?.email || "—"} · {item.changeReason}
                    </span>
                  </p>
                ))}
            </div>
            <div>
              <p className="text-sm font-medium text-muted-foreground">Відповідальний ССП</p>
              <SspUnitsDisplay value={ssp} clamp={false} />
            </div>
          </div>
        )}

        {canSupplement ? (
          <form action={supplementMeasureAction} className="space-y-4 rounded-2xl border border-black p-4">
            <input type="hidden" name="role" value={role} />
            <input type="hidden" name="year" value={year} />
            <input type="hidden" name="measure_id" value={measure.id} />
            <input type="hidden" name="expected_updated_at" value={measure.updatedAt.getTime()} />
            <h3 className="text-lg font-semibold">Доповнення</h3>
            <label className="block space-y-1 text-sm">
              <span className="font-medium">Поле</span>
              <select name="field" className="h-11 w-full rounded-md border border-input bg-background px-3">
                <option value="activityText">Заходи / напрями діяльності</option>
                <option value="criteriaText">Критерії оцінки ефективності</option>
              </select>
            </label>
            <RecommendationFieldBlock label="Текст доповнення" htmlFor="content" required>
              <Textarea id="content" name="content" rows={3} required />
            </RecommendationFieldBlock>
            <RecommendationFieldBlock label="Причина змін" htmlFor="reason" required>
              <Input id="reason" name="reason" required />
            </RecommendationFieldBlock>
            <Button type="submit" className="bg-[#3a6fb8] hover:bg-[#2f5e9a]">
              Зберегти доповнення
            </Button>
          </form>
        ) : null}

        {measure.status !== "draft" ? (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold">Результати виконання</h3>
            {(measure.publishedExecutionState || measure.publishedConclusion) && measure.status !== "published" ? (
              <div className="rounded-2xl border border-black bg-[#f5f7fa] p-4 text-sm">
                <p className="font-medium">Остання верифікована редакція лишається опублікованою</p>
                <p className="mt-2 whitespace-pre-line">{measure.publishedExecutionState || "—"}</p>
                <p className="mt-2 whitespace-pre-line">{measure.publishedConclusion || "—"}</p>
              </div>
            ) : null}
            {canEditResult ? (
              <form action={saveResultAction} className="space-y-4">
                <input type="hidden" name="year" value={year} />
                <input type="hidden" name="measure_id" value={measure.id} />
                <input type="hidden" name="expected_updated_at" value={measure.updatedAt.getTime()} />
                <RecommendationFieldBlock label="Стан виконання" htmlFor="execution" required>
                  <Textarea id="execution" name="execution" rows={4} defaultValue={measure.executionState} />
                </RecommendationFieldBlock>
                <RecommendationFieldBlock label="Висновок" htmlFor="conclusion" required>
                  <Textarea id="conclusion" name="conclusion" rows={4} defaultValue={measure.conclusion} />
                </RecommendationFieldBlock>
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button type="submit" name="intent" value="draft" variant="outline" formNoValidate>
                    Зберегти чернетку
                  </Button>
                  <Button type="submit" name="intent" value="submit" className="bg-[#3a6fb8] hover:bg-[#2f5e9a]">
                    Надіслати на погодження
                  </Button>
                </div>
              </form>
            ) : (
              <div className="space-y-2 text-sm">
                <p className="font-medium">Поточна робоча редакція</p>
                <p className="whitespace-pre-line">{measure.executionState || "—"}</p>
                <p className="whitespace-pre-line">{measure.conclusion || "—"}</p>
                {measure.submittedAt ? (
                  <p className="text-muted-foreground">Надіслано: {measure.submittedAt.toLocaleString("uk-UA")}</p>
                ) : null}
              </div>
            )}
            {measure.managerComment ? (
              <p className="text-sm">
                <span className="font-medium">Коментар керівника: </span>
                {measure.managerComment}
              </p>
            ) : null}
            {measure.analystComment ? (
              <p className="text-sm">
                <span className="font-medium">Коментар аналітика: </span>
                {measure.analystComment}
              </p>
            ) : null}
          </div>
        ) : null}

        {canManage ? (
          <form action={managerReviewAction} className="space-y-3 rounded-2xl border border-black p-4">
            <input type="hidden" name="year" value={year} />
            <input type="hidden" name="measure_id" value={measure.id} />
            <input type="hidden" name="expected_updated_at" value={measure.updatedAt.getTime()} />
            <RecommendationFieldBlock label="Коментар керівника" htmlFor="manager-comment" optional>
              <Textarea id="manager-comment" name="comment" rows={3} />
            </RecommendationFieldBlock>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" name="intent" value="approve" className="bg-[#3a6fb8] hover:bg-[#2f5e9a]">
                Погоджено
              </Button>
              <Button type="submit" name="intent" value="return" variant="outline">
                Повернути на доопрацювання
              </Button>
            </div>
          </form>
        ) : null}

        {canAnalyze ? (
          <form action={analystReviewAction} className="space-y-3 rounded-2xl border border-black p-4">
            <input type="hidden" name="year" value={year} />
            <input type="hidden" name="measure_id" value={measure.id} />
            <input type="hidden" name="expected_updated_at" value={measure.updatedAt.getTime()} />
            <RecommendationFieldBlock label="Коментар аналітика" htmlFor="analyst-comment" optional>
              <Textarea id="analyst-comment" name="comment" rows={3} />
            </RecommendationFieldBlock>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" name="intent" value="approve" className="bg-[#3a6fb8] hover:bg-[#2f5e9a]">
                Верифіковано
              </Button>
              <Button type="submit" name="intent" value="return" variant="outline">
                Повернути на доопрацювання
              </Button>
            </div>
          </form>
        ) : null}

        {measure.editions.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-lg font-semibold">Верифіковані редакції</h3>
            {measure.editions.map((edition) => (
              <div key={edition.id} className="rounded-xl border border-black/15 p-3 text-sm">
                <p className="text-muted-foreground">
                  {edition.verifiedAt.toLocaleString("uk-UA")} · {edition.verifiedBy?.fullName || edition.verifiedBy?.email || "—"}
                </p>
                <p className="mt-1 whitespace-pre-line">{edition.executionState}</p>
                <p className="mt-1 whitespace-pre-line">{edition.conclusion}</p>
              </div>
            ))}
          </div>
        ) : null}

        {measure.revisions.some((item) => item.fieldKey === "executionState" || item.fieldKey === "conclusion") ? (
          <div className="space-y-2">
            <h3 className="text-lg font-semibold">Історія результатів</h3>
            {measure.revisions
              .filter((item) => item.fieldKey === "executionState" || item.fieldKey === "conclusion")
              .map((item) => (
                <p key={item.id} className="text-sm">
                  <span className="font-medium">{FIELD_LABEL[item.fieldKey] ?? item.fieldKey}: </span>
                  {item.content}
                  <span className="block text-xs text-muted-foreground">
                    {item.createdAt.toLocaleString("uk-UA")} · {item.changeReason}
                  </span>
                </p>
              ))}
          </div>
        ) : null}

        {!archived && measure.status === "draft" && (role === "editor" || role === "admin") ? (
          <form action={deleteMeasureAction}>
            <input type="hidden" name="role" value={role} />
            <input type="hidden" name="year" value={year} />
            <input type="hidden" name="measure_id" value={measure.id} />
            <Button type="submit" variant="destructive">
              Видалити
            </Button>
          </form>
        ) : null}
        {!archived && role === "admin" && measure.status !== "draft" ? (
          <form action={deleteMeasureAction} className="space-y-2 rounded-2xl border border-black p-4">
            <input type="hidden" name="role" value="admin" />
            <input type="hidden" name="year" value={year} />
            <input type="hidden" name="measure_id" value={measure.id} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="confirm_delete" required />
              Підтверджую видалення заходу
            </label>
            <Button type="submit" variant="destructive">
              Видалити захід
            </Button>
          </form>
        ) : null}
      </section>
    </EditorFieldBarProvider>
  );
}
