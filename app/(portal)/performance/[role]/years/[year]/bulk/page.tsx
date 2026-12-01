import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { saveBulkMeasuresAction } from "@/app/(portal)/performance/actions";
import { BulkMeasureForm } from "@/components/performance/bulk-measure-form";
import { buttonVariants } from "@/components/ui/button";
import { getDepartments } from "@/lib/admin/departments-store";
import { requireAuth, requireReportingAccess } from "@/lib/auth/session";
import { getPerformanceFolder } from "@/lib/performance/queries";
import { PERFORMANCE_INDICATORS } from "@/lib/reporting/catalog";
import { cn } from "@/lib/utils";

export default async function BulkPerformanceMeasuresPage({
  params,
  searchParams,
}: {
  params: Promise<{ role: string; year: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { role, year: yearRaw } = await params;
  const query = await searchParams;
  const year = Number(yearRaw);
  if ((role !== "editor" && role !== "admin") || !Number.isInteger(year)) notFound();
  const profile =
    role === "admin" ? await requireAuth() : await requireReportingAccess(PERFORMANCE_INDICATORS, "editor");
  if (role === "admin" && !profile.roles.includes("admin")) redirect("/dashboard");
  const folder = await getPerformanceFolder(year);
  if (!folder || folder.archivedAt) notFound();
  const departments = (await getDepartments()).filter((item) => item.isActive).map((item) => ({ id: item.id, name: item.name }));

  return (
    <section className="space-y-5">
      {query.error ? <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{query.error}</p> : null}
      <Link href={`/performance/${role}/years/${year}`} className={cn(buttonVariants({ variant: "outline" }))}>
        До річної папки
      </Link>
      <h2 className="text-2xl font-semibold">Додати показники</h2>
      <BulkMeasureForm
        action={saveBulkMeasuresAction}
        role={role}
        year={year}
        groups={folder.groups.map((group) => ({ id: group.id, title: group.title, position: group.position }))}
        departments={departments}
      />
    </section>
  );
}
