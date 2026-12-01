import { SspUnitsDisplay } from "@/components/ssp-units-display";
import { PERFORMANCE_FULL_TITLE } from "@/lib/reporting/catalog";
import { performanceMeasureNumber } from "@/lib/performance/labels";
import { listPublicPerformanceFolders } from "@/lib/performance/queries";

export async function PerformanceYearPublicView({
  year,
  showTitle = true,
}: {
  year: number;
  showTitle?: boolean;
}) {
  const folders = await listPublicPerformanceFolders({ archived: null, year, query: "" });
  const folder = folders[0];

  return (
    <section className="space-y-6">
      {showTitle ? (
        <h1 className="text-3xl font-semibold leading-tight">
          {PERFORMANCE_FULL_TITLE} {year}
        </h1>
      ) : null}
      {!folder ? (
        <p className="text-base text-muted-foreground">За цей рік опублікованих показників ще немає.</p>
      ) : (
        folder.groups.map((group) => (
          <div key={group.id} className="overflow-hidden rounded-3xl border border-black bg-white">
            <div className="border-b border-black bg-[#f5f7fa] px-4 py-3 text-lg font-semibold">{group.title}</div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] border-collapse text-sm">
                <thead className="bg-[#f5f7fa]">
                  <tr className="border-b border-black">
                    <th className="p-3 text-left font-semibold">№</th>
                    <th className="p-3 text-left font-semibold">Заходи / напрями діяльності</th>
                    <th className="p-3 text-left font-semibold">Критерії оцінки ефективності</th>
                    <th className="p-3 text-left font-semibold">Відповідальний ССП</th>
                    <th className="p-3 text-left font-semibold">Стан виконання</th>
                    <th className="p-3 text-left font-semibold">Висновок</th>
                  </tr>
                </thead>
                <tbody>
                  {group.measures.map((measure) => (
                    <tr key={measure.id} className="border-t border-black align-top">
                      <td className="whitespace-nowrap p-3 font-medium">{performanceMeasureNumber(group.position, measure.position)}</td>
                      <td className="p-3 whitespace-pre-line">
                        {measure.activityText || "—"}
                        {measure.supplements
                          .filter((item) => item.fieldKey === "activityText")
                          .map((item, index) => (
                            <p key={index} className="mt-2 text-muted-foreground">
                              {item.content}
                            </p>
                          ))}
                      </td>
                      <td className="p-3 whitespace-pre-line">
                        {measure.criteriaText || "—"}
                        {measure.supplements
                          .filter((item) => item.fieldKey === "criteriaText")
                          .map((item, index) => (
                            <p key={index} className="mt-2 text-muted-foreground">
                              {item.content}
                            </p>
                          ))}
                      </td>
                      <td className="p-3">
                        <SspUnitsDisplay value={measure.departments.join(" | ")} clamp={false} />
                      </td>
                      <td className="p-3 whitespace-pre-line">{measure.publishedExecutionState || "—"}</td>
                      <td className="p-3 whitespace-pre-line">{measure.publishedConclusion || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))
      )}
    </section>
  );
}