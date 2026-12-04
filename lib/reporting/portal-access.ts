import { ROLE_LABEL_UK } from "@/lib/auth/roles";
import type { UserRole } from "@/lib/types";

import {
  INTERNAL_AUDITS,
  PERFORMANCE_INDICATORS,
  OPERATIONAL_ROLES,
  REPORTING_TYPES,
  isOperationalRole,
  isReportingType,
  reportingTypeHref,
  workspaceHref,
  type OperationalRole,
} from "@/lib/reporting/catalog";

export type ReportingAssignment = {
  reportingType: string;
  role: OperationalRole;
};

export function normalizeAssignments(
  profileRoles: UserRole[],
  stored: Array<{ reportingType: string; role: UserRole }>,
): ReportingAssignment[] {
  const known = stored.filter(
    (item): item is ReportingAssignment => isReportingType(item.reportingType) && isOperationalRole(item.role),
  );
  if (known.length > 0) return known;
  return profileRoles.filter(isOperationalRole).map((role) => ({
    reportingType: INTERNAL_AUDITS,
    role,
  }));
}

/** Ролі для наявних сторінок внутрішніх аудитів: адміністратор і ролі саме цього типу. */
export function effectiveInternalRoles(profileRoles: UserRole[], assignments: ReportingAssignment[]): UserRole[] {
  const roles = new Set<UserRole>();
  if (profileRoles.includes("admin")) roles.add("admin");
  const stored = assignments.filter((item) => item.reportingType === INTERNAL_AUDITS);
  const source =
    assignments.length > 0 ? stored.map((item) => item.role) : profileRoles.filter(isOperationalRole);
  for (const role of source) roles.add(role);
  return [...roles];
}

export function rolesForType(assignments: ReportingAssignment[], typeKey: string): OperationalRole[] {
  return OPERATIONAL_ROLES.filter((role) =>
    assignments.some((item) => item.reportingType === typeKey && item.role === role),
  );
}

export function canAccessReportingType(input: {
  isAdmin: boolean;
  assignments: ReportingAssignment[];
  typeKey: string;
  role?: OperationalRole;
}): boolean {
  if (!isReportingType(input.typeKey)) return false;
  if (input.isAdmin) return true;
  return input.assignments.some(
    (item) => item.reportingType === input.typeKey && (!input.role || item.role === input.role),
  );
}

export type SidebarReportingLink = {
  key: string;
  href: string;
  label: string;
};

export function sidebarReportingLinks(input: {
  isAdmin: boolean;
  assignments: ReportingAssignment[];
}): SidebarReportingLink[] {
  return REPORTING_TYPES.filter(
    (type) => input.isAdmin || rolesForType(input.assignments, type.key).length > 0,
  ).map((type) => ({
    key: type.key,
    label: type.label,
    href: reportingTypeHref({
      typeKey: type.key,
      isAdmin: input.isAdmin,
      roles: rolesForType(input.assignments, type.key),
    }),
  }));
}

export type RoleBarPill = {
  key: string;
  label: string;
  href: string;
};

export function roleBarForType(input: {
  typeKey: string;
  isAdmin: boolean;
  assignments: ReportingAssignment[];
}): RoleBarPill[] {
  const assigned = rolesForType(input.assignments, input.typeKey);
  if (input.isAdmin && (input.typeKey === INTERNAL_AUDITS || input.typeKey === PERFORMANCE_INDICATORS)) {
    return [
      { key: "manage", label: "Адміністрування", href: workspaceHref(input.typeKey, "manage") },
      ...OPERATIONAL_ROLES.map((role) => ({
        key: role,
        label: ROLE_LABEL_UK[role],
        href: workspaceHref(input.typeKey, role),
      })),
    ];
  }
  return assigned.map((role) => ({
    key: role,
    label: ROLE_LABEL_UK[role],
    href: workspaceHref(input.typeKey, role),
  }));
}

/** Адміністратор уже має повний доступ, тож операційні ролі разом із ним не зберігаються. */
export function operationalGrantsForProfile<T>(grants: T[], isAdmin: boolean): T[] {
  return isAdmin ? [] : grants;
}

export function formatPortalRoleSummary(profileRoles: UserRole[], assignments: ReportingAssignment[]): string {
  const labels: string[] = [];
  if (profileRoles.includes("admin")) labels.push(ROLE_LABEL_UK.admin);
  const seen = new Set<OperationalRole>();
  for (const type of REPORTING_TYPES) {
    for (const role of rolesForType(assignments, type.key)) {
      if (seen.has(role)) continue;
      seen.add(role);
      labels.push(ROLE_LABEL_UK[role]);
    }
  }
  return labels.length ? labels.join(", ") : "без призначених ролей";
}
