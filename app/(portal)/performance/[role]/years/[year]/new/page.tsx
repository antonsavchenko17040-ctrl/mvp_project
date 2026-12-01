import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { saveMeasureAction } from "@/app/(portal)/performance/actions";
import { SspUnitMultiSelect } from "@/components/ssp-unit-multi-select";
import { Button, buttonVariants } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { requireAuth, requireReportingAccess } from "@/lib/auth/session";
import { getDepartments } from "@/lib/admin/departments-store";
import { getPerformanceFolder } from "@/lib/performance/queries";
import { EditorFieldBarProvider, RecommendationFieldBlock } from "@/components/editor/recommendation-field-block";
import { PERFORMANCE_INDICATORS } from "@/lib/reporting/catalog";
import { cn } from "@/lib/utils";

export default async function NewPerformanceMeasurePage({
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
    <EditorFieldBarProvider>
      <section className="mx-auto max-w-3xl space-y-5">
        {query.error ? <p className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">{query.error}</p> : null}
        <Link href={`/performance/${role}/years/${year}`} className={cn(buttonVariants({ variant: "outline" }))}>
          До річної папки
        </Link>
        <form action={saveMeasureAction} className="space-y-5">
          <input type="hidden" name="role" value={role} />
          <input type="hidden" name="year" value={year} />
          <RecommendationFieldBlock label="Група заходів" htmlFor="group_id" required>
            <select id="group_id" name="group_id" className="h-11 w-full rounded-md border border-input bg-background px-3" defaultValue="">
              <option value="">Нова група</option>
              {folder.groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.position}. {group.title}
                </option>
              ))}
            </select>
          </RecommendationFieldBlock>
          <RecommendationFieldBlock label="Назва нової групи" htmlFor="new_group" optional>
            <Input id="new_group" name="new_group" placeholder="Якщо групи ще немає в списку" />
          </RecommendationFieldBlock>
          <RecommendationFieldBlock label="Заходи / напрями діяльності" htmlFor="activity" required>
            <Textarea id="activity" name="activity" rows={4} />
          </RecommendationFieldBlock>
          <RecommendationFieldBlock label="Критерії оцінки ефективності" htmlFor="criteria" required>
            <Textarea id="criteria" name="criteria" rows={4} />
          </RecommendationFieldBlock>
          <RecommendationFieldBlock label="Відповідальний підрозділ" htmlFor="ssp_unit" required>
            <SspUnitMultiSelect departments={departments} />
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
      </section>
    </EditorFieldBarProvider>
  );
}
