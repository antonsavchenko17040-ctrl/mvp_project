import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import {
  archiveFolderAction,
  createGroupAction,
  deleteFolderAction,
  deleteGroupAction,
} from "@/app/(portal)/performance/actions";
import { PerformanceStatusBadge } from "@/components/performance/status-badge";
import { SspUnitsDisplay } from "@/components/ssp-units-display";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { requireAuth, requireReportingAccess } from "@/lib/auth/session";
import { performanceMeasureNumber } from "@/lib/performance/labels";
import { getPerformanceFolder } from "@/lib/performance/queries";
import { PERFORMANCE_INDICATORS, isOperationalRole } from "@/lib/reporting/catalog";
import { dataTable } from "@/lib/ui/data-table";

export default async function PerformanceFolderPage({
  params,
  searchParams,
}: {
  params: Promise<{ role: string; year: string }>;
  searchParams: Promise<{ error?: string; q?: string }>;
}) {
  const { role, year: yearRaw } = await params;
  const query = await searchParams;
  const year = Number(yearRaw);
  if ((role !== "admin" && role !== "editor" && !isOperationalRole(role)) || !Number.isInteger(year)) notFound();
  if (role !== "editor" && role !== "admin") {
    redirect(`/performance/${role}?q=${year}`);
  }
  const profile =
    role === "admin" ? await requireAuth() : await requireReportingAccess(PERFORMANCE_INDICATORS, "editor");
  if (role === "admin" && !profile.roles.includes("admin")) redirect("/dashboard");

  const folder = await getPerformanceFolder(year);
  if (!folder) notFound();
  const q = (query.q ?? "").trim().toLowerCase();
  const archived = folder.archivedAt != null;
  const allVerified =
    folder.groups.every((group) => group.measures.every((measure) => measure.status === "published"));

  return (
    <section className="space-y-5">
      {query.error ? (
        <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{query.error}</p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/performance/${role}`} className={cn(buttonVariants({ variant: "outline" }))}>
          До переліку папок
        </Link>
        {archived ? <span className="text-sm font-medium">Архів. Лише перегляд.</span> : null}
      </div>

      {!archived ? (
        <div className="flex flex-wrap gap-2">
          <Link href={`/performance/${role}/years/${year}/new`} className={cn(buttonVariants(), "bg-[#3a6fb8] hover:bg-[#2f5e9a]")}>
            Додати показник
          </Link>
          <Link href={`/performance/${role}/years/${year}/bulk`} className={cn(buttonVariants({ variant: "outline" }))}>
            Додати показники
          </Link>
        </div>
      ) : null}

      <form className="max-w-md" method="get">
        <Input name="q" defaultValue={query.q ?? ""} placeholder="Пошук не змінює номери заходів" />
      </form>

      {!archived ? (
        <form action={createGroupAction} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="role" value={role} />
          <input type="hidden" name="year" value={year} />
          <label className="min-w-[16rem] flex-1 space-y-1 text-sm">
            <span className="font-medium">Нова група заходів</span>
            <Input name="title" required placeholder="Назва групи" />
          </label>
          <Button type="submit" variant="outline">
            Створити групу
          </Button>
        </form>
      ) : null}

      {folder.groups.length === 0 ? <p className="text-muted-foreground">Груп заходів ще немає.</p> : null}

      {folder.groups.map((group) => {
        const measures = group.measures.filter((measure) => {
          if (!q) return true;
          const number = performanceMeasureNumber(group.position, measure.position);
          return (
            number.includes(q) ||
            measure.activityText.toLowerCase().includes(q) ||
            measure.criteriaText.toLowerCase().includes(q) ||
            group.title.toLowerCase().includes(q) ||
            measure.departments.some((item) => item.department.name.toLowerCase().includes(q))
          );
        });
        if (q && measures.length === 0) return null;
        return (
          <div key={group.id} className={dataTable.wrap}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black bg-[#f5f7fa] px-4 py-3">
              <h2 className="text-lg font-semibold">
                {group.position}. {group.title}
              </h2>
              {!archived && (role === "admin" || group.measures.every((measure) => measure.status === "draft")) ? (
                <form action={deleteGroupAction} className="flex items-center gap-2">
                  <input type="hidden" name="role" value={role} />
                  <input type="hidden" name="year" value={year} />
                  <input type="hidden" name="group_id" value={group.id} />
                  {role === "admin" && group.measures.length > 0 ? (
                    <label className="flex items-center gap-1 text-xs">
                      <input type="checkbox" name="confirm_delete" />
                      Підтвердити видалення
                    </label>
                  ) : null}
                  <Button type="submit" variant="destructive" size="sm">
                    Видалити групу
                  </Button>
                </form>
              ) : null}
            </div>
            <table className={`${dataTable.table} min-w-[960px]`}>
              <thead className={dataTable.thead}>
                <tr className={dataTable.headRow}>
                  <th className={dataTable.th}>№</th>
                  <th className={dataTable.th}>Заходи / напрями діяльності</th>
                  <th className={dataTable.th}>Критерії оцінки ефективності</th>
                  <th className={dataTable.th}>Відповідальний ССП</th>
                  <th className={dataTable.th}>Етап виконання</th>
                </tr>
              </thead>
              <tbody>
                {measures.length === 0 ? (
                  <tr>
                    <td className={dataTable.emptyCell} colSpan={5}>
                      У групі ще немає заходів.
                    </td>
                  </tr>
                ) : (
                  measures.map((measure) => (
                    <tr key={measure.id} className={`${dataTable.bodyRowFluid} hover:bg-[#f2ecbe]`}>
                      <td className={dataTable.cellFluid}>{performanceMeasureNumber(group.position, measure.position)}</td>
                      <td className={dataTable.cellFluid}>
                        <Link
                          href={`/performance/${role}/years/${year}/measures/${measure.id}`}
                          className="font-medium hover:underline"
                        >
                          {measure.activityText || "Чернетка без назви"}
                        </Link>
                      </td>
                      <td className={dataTable.cellFluid}>{measure.criteriaText || "—"}</td>
                      <td className={dataTable.cellFluid}>
                        <SspUnitsDisplay
                          value={measure.departments.map((item) => item.department.name).join(" | ")}
                          clamp={false}
                        />
                      </td>
                      <td className={dataTable.cellFluid}>
                        <PerformanceStatusBadge status={measure.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        );
      })}

      {!archived ? (
        <form action={archiveFolderAction} className="space-y-2">
          <input type="hidden" name="role" value={role} />
          <input type="hidden" name="year" value={year} />
          <Button type="submit" variant="outline" disabled={!allVerified}>
            Архівувати річну папку
          </Button>
          {!allVerified ? (
            <p className="text-sm text-muted-foreground">
              Архівування стане доступним, коли кожен захід матиме статус «Верифіковано».
            </p>
          ) : null}
        </form>
      ) : null}

      {role === "admin" ? (
        <form action={deleteFolderAction} className="space-y-2 rounded-2xl border border-black p-4">
          <input type="hidden" name="year" value={year} />
          <p className="text-sm font-medium">Критична операція. Папка, групи та заходи будуть видалені.</p>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="confirm_delete" required />
            Підтверджую видалення річної папки {year}
          </label>
          <Button type="submit" variant="destructive">
            Видалити річну папку
          </Button>
        </form>
      ) : null}
    </section>
  );
}
