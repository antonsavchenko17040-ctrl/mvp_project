import { notFound, redirect } from "next/navigation";

import { requireReportingAccess } from "@/lib/auth/session";
import {
  INTERNAL_AUDITS,
  isOperationalRole,
  isReportingType,
  reportingTypeDefinition,
  workspaceHref,
} from "@/lib/reporting/catalog";

export default async function ReportingRolePage({
  params,
}: {
  params: Promise<{ type: string; role: string }>;
}) {
  const { type, role } = await params;
  if (!isReportingType(type) || !isOperationalRole(role)) notFound();
  await requireReportingAccess(type, role);
  if (type === INTERNAL_AUDITS || reportingTypeDefinition(type)?.implemented) {
    redirect(workspaceHref(type, role));
  }
  return <p className="text-base text-muted-foreground">Розділ у розробці</p>;
}
