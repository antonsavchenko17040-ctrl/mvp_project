import { performanceStatusLabel } from "@/lib/performance/labels";
import { cn } from "@/lib/utils";

const TONE: Record<string, string> = {
  draft: "bg-zinc-100 text-zinc-800",
  in_progress: "bg-sky-100 text-sky-900",
  manager_review: "bg-amber-100 text-amber-950",
  analyst_review: "bg-violet-100 text-violet-950",
  revision: "bg-orange-100 text-orange-950",
  published: "bg-emerald-100 text-emerald-950",
};

export function PerformanceStatusBadge({ status }: { status: string }) {
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", TONE[status] ?? "bg-muted")}>
      {performanceStatusLabel(status)}
    </span>
  );
}
