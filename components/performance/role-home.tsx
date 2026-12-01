import Link from "next/link";

import { PerformanceStatusBadge } from "@/components/performance/status-badge";
import { SspUnitsDisplay } from "@/components/ssp-units-display";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createYearFolderAction } from "@/app/(portal)/performance/actions";
import { calendarYearInKyiv, performanceMeasureNumber } from "@/lib/performance/labels";
import { listPerformanceFolders, listVisiblePerformanceMeasures } from "@/lib/performance/queries";
import type { PerformanceAccess } from "@/lib/performance/access";
import { dataTable } from "@/lib/ui/data-table";
import type { OperationalRole } from "@/lib/reporting/catalog";

export async function PerformanceRoleHome({
  role,
  access,
  query,
  error,
}: {
  role: OperationalRole | "admin";
  access: PerformanceAccess;
  query: string;
  error: string;
}) {
  if (role === "editor" || role === "admin") {
    const folders = await listPerformanceFolders();
    const maxYear = calendarYearInKyiv();
    return (
      <section className="space-y-6">
        {error ? <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p> : null}
        <form action={createYearFolderAction} className="flex flex-wrap items-end gap-3">
          <input type="hidden" name="role" value={role} />
          <label className="space-y-1 text-sm">
            <span className="font-medium">Рік</span>
            <Input name="year" type="number" min={2000} max={maxYear} required className="w-32" />
          </label>
          <Button type="submit" className="bg-[#3a6fb8] hover:bg-[#2f5e9a]">
            Створити річну папку
          </Button>
        </form>
        {folders.length === 0 ? (
          <p className="text-muted-foreground">Річних папок ще немає.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {folders.map((folder) => {
              const count = folder.groups.reduce((sum, group) => sum + group.measures.length, 0);
              return (
                <Link
                  key={folder.id}
                  href={`/performance/${role}/years/${folder.year}`}
                  className="rounded-3xl border border-black bg-white p-5 transition-colors hover:bg-[#f2ecbe]"
                >
                  <p className="text-sm text-muted-foreground">{folder.archivedAt ? "Архів" : "Активна"}</p>
                  <p className="mt-1 text-3xl font-semibold">{folder.year}</p>
                  <p className="mt-2 text-sm text-muted-foreground">Заходів: {count}</p>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  const measures = await listVisiblePerformanceMeasures({ access, role, query });
  return (
    <section className="space-y-4">
      {error ? <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p> : null}
      <form className="max-w-md" method="get">
        <Input name="q" defaultValue={query} placeholder="Пошук за номером, текстом або ССП" />
      </form>
      <div className={dataTable.wrap}>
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
                  Заходів за вашими правами немає.
                </td>
              </tr>
            ) : (
              measures.map((measure) => (
                <tr key={measure.id} className={`${dataTable.bodyRowFluid} hover:bg-[#f2ecbe]`}>
                  <td className={dataTable.cellFluid}>
                    {performanceMeasureNumber(measure.group.position, measure.position)}
                  </td>
                  <td className={dataTable.cellFluid}>
                    <Link
                      href={`/performance/${role}/years/${measure.group.folder.year}/measures/${measure.id}`}
                      className="font-medium hover:underline"
                    >
                      {measure.activityText || "—"}
                    </Link>
                    <p className="text-xs text-muted-foreground">{measure.group.folder.year}</p>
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
    </section>
  );
}
