import { notFound } from "next/navigation";

import { PerformanceYearPublicView } from "@/components/performance/year-public-view";
import { requireAuth } from "@/lib/auth/session";

export default async function PortalPerformanceYearPage({ params }: { params: Promise<{ year: string }> }) {
  await requireAuth();
  const year = Number((await params).year);
  if (!Number.isInteger(year)) notFound();
  return <PerformanceYearPublicView year={year} showTitle={false} />;
}
