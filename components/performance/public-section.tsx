import Link from "next/link";

import { listPublicPerformanceFolders } from "@/lib/performance/queries";

export async function PerformancePublicSection({
  archiveFilter,
  yearFilter,
  titleQuery,
  basePath,
}: {
  archiveFilter: "active" | "archived" | "all";
  yearFilter: number | null;
  titleQuery: string;
  basePath: string;
}) {
  const folders = await listPublicPerformanceFolders({
    archived: archiveFilter === "all" ? null : archiveFilter === "archived",
    year: yearFilter,
    query: titleQuery,
  });
  if (folders.length === 0 && !titleQuery && yearFilter == null) return null;

  return (
    <div className="space-y-3 border-t border-black/10 pt-6">
      <h2 className="text-3xl font-semibold xl:text-4xl">Показники діяльності</h2>
      {folders.length === 0 ? (
        <p className="text-base text-muted-foreground">За обраними фільтрами показників не знайдено.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {folders.map((folder) => (
            <Link
              key={folder.id}
              href={`${basePath}/${folder.year}`}
              className="rounded-3xl border border-black bg-white p-5 transition-colors hover:bg-[#f2ecbe]"
            >
              <p className="text-sm text-muted-foreground">{folder.archivedAt ? "Архів" : "Активна папка"}</p>
              <p className="mt-1 text-2xl font-semibold">{folder.year}</p>
              <ul className="mt-3 space-y-2 text-sm">
                {folder.groups.slice(0, 3).map((group) => (
                  <li key={group.id}>
                    <span className="font-medium">{group.title}</span>
                    <span className="text-muted-foreground"> · {group.measures.length}</span>
                  </li>
                ))}
              </ul>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
