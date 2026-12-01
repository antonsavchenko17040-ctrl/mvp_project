import { notFound } from "next/navigation";

import { PerformanceYearPublicView } from "@/components/performance/year-public-view";

export default async function PublicPerformanceYearPage({ params }: { params: Promise<{ year: string }> }) {
  const year = Number((await params).year);
  if (!Number.isInteger(year)) notFound();
  return <PerformanceYearPublicView year={year} />;
}
