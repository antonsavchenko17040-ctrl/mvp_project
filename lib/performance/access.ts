import type { OperationalRole } from "@/lib/reporting/catalog";
import { PERFORMANCE_INDICATORS, isOperationalRole } from "@/lib/reporting/catalog";
import { db } from "@/lib/db";

export type PerformanceAccess = {
  profileId: string;
  isAdmin: boolean;
  roles: Set<OperationalRole>;
  departmentIds: string[];
};

export async function loadPerformanceAccess(profileId: string, isAdmin: boolean): Promise<PerformanceAccess> {
  const [roleRows, memberships] = await Promise.all([
    db.profileReportingRole.findMany({
      where: { profileId, reportingType: PERFORMANCE_INDICATORS },
      select: { role: true },
    }),
    db.departmentMember.findMany({
      where: { profileId },
      select: { departmentId: true },
    }),
  ]);

  return {
    profileId,
    isAdmin,
    roles: new Set(roleRows.map((row) => row.role).filter(isOperationalRole)),
    departmentIds: memberships.map((row) => row.departmentId),
  };
}

export function hasPerformanceRole(access: PerformanceAccess, role: OperationalRole): boolean {
  return access.isAdmin || access.roles.has(role);
}

export function sharesPerformanceDepartment(access: PerformanceAccess, departmentIds: string[]): boolean {
  if (access.isAdmin) return true;
  return departmentIds.some((id) => access.departmentIds.includes(id));
}
