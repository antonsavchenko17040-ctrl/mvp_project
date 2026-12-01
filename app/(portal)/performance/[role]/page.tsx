import { notFound, redirect } from "next/navigation";

import { PerformanceRoleHome } from "@/components/performance/role-home";
import { requireAuth, requireReportingAccess } from "@/lib/auth/session";
import { loadPerformanceAccess } from "@/lib/performance/access";
import { PERFORMANCE_INDICATORS, isOperationalRole } from "@/lib/reporting/catalog";

export default async function PerformanceRolePage({
  params,
  searchParams,
}: {
  params: Promise<{ role: string }>;
  searchParams: Promise<{ q?: string; error?: string }>;
}) {
  const { role } = await params;
  const query = await searchParams;
  if (role !== "admin" && !isOperationalRole(role)) notFound();

  const profile =
    role === "admin" ? await requireAuth() : await requireReportingAccess(PERFORMANCE_INDICATORS, role);
  if (role === "admin" && !profile.roles.includes("admin")) redirect("/dashboard");
  const access = await loadPerformanceAccess(profile.id, profile.roles.includes("admin"));

  return (
    <PerformanceRoleHome
      role={role}
      access={access}
      query={(query.q ?? "").trim()}
      error={query.error ?? ""}
    />
  );
}
