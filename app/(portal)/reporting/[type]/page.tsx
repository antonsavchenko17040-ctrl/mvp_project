import { notFound, redirect } from "next/navigation";

import { requireAuth } from "@/lib/auth/session";
import {
  PERFORMANCE_INDICATORS,
  isReportingType,
  reportingTypeDefinition,
  workspaceHref,
} from "@/lib/reporting/catalog";
import { rolesForType } from "@/lib/reporting/portal-access";

export default async function ReportingTypePage({ params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  if (!isReportingType(type)) notFound();
  const profile = await requireAuth();
  if (!profile.isActive) redirect("/dashboard");

  const isAdmin = profile.roles.includes("admin");
  const roles = rolesForType(profile.reportingAssignments, type);
  if (!isAdmin && roles.length === 0) redirect("/dashboard");

  const definition = reportingTypeDefinition(type);
  if (type === "internal_audits" && isAdmin) redirect("/admin");
  if (roles[0]) redirect(workspaceHref(type, roles[0]));
  if (isAdmin && type === PERFORMANCE_INDICATORS) redirect(workspaceHref(type, "manage"));
  if (!definition?.implemented) {
    return <p className="text-base text-muted-foreground">Розділ у розробці</p>;
  }
  redirect("/dashboard");
}
