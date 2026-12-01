import type { UserRole } from "@/lib/types";

export const INTERNAL_AUDITS = "internal_audits";

export const OPERATIONAL_ROLES = ["editor", "ssp", "manager", "analyst"] as const;
export type OperationalRole = (typeof OPERATIONAL_ROLES)[number];

export type ReportingTypeDefinition = {
  key: string;
  label: string;
  /** Наявний функціонал рекомендацій живе лише тут. */
  implemented: boolean;
};

export const REPORTING_TYPES: readonly ReportingTypeDefinition[] = [
  { key: INTERNAL_AUDITS, label: "Внутрішні аудити", implemented: true },
  { key: "performance_indicators", label: "Показники діяльності", implemented: false },
  { key: "annual_planning", label: "Річне планування", implemented: false },
  { key: "quarterly_planning", label: "Квартальне планування", implemented: false },
  { key: "audit_strategy_2026_2030", label: "Стратегія внутрішнього аудиту 2026-2030", implemented: false },
] as const;

const TYPE_KEYS = new Set(REPORTING_TYPES.map((item) => item.key));
const OPERATIONAL_ROLE_SET = new Set<string>(OPERATIONAL_ROLES);

const ADMIN_CONSOLE_PREFIXES = ["/admin/users", "/admin/audit-log", "/admin/departments"];

const INTERNAL_ROLE_PREFIX: Record<OperationalRole, string> = {
  editor: "/editor",
  ssp: "/ssp",
  manager: "/manager",
  analyst: "/analyst",
};

export function isReportingType(value: string): boolean {
  return TYPE_KEYS.has(value);
}

export function isOperationalRole(value: string): value is OperationalRole {
  return OPERATIONAL_ROLE_SET.has(value);
}

export function reportingTypeDefinition(key: string): ReportingTypeDefinition | null {
  return REPORTING_TYPES.find((item) => item.key === key) ?? null;
}

export function workspaceHref(typeKey: string, role: OperationalRole | "manage"): string {
  if (typeKey === INTERNAL_AUDITS) {
    if (role === "manage") return "/admin";
    return INTERNAL_ROLE_PREFIX[role];
  }
  if (role === "manage") return `/reporting/${typeKey}`;
  return `/reporting/${typeKey}/${role}`;
}

export function reportingTypeHref(input: {
  typeKey: string;
  isAdmin: boolean;
  roles: OperationalRole[];
}): string {
  if (input.typeKey === INTERNAL_AUDITS && input.isAdmin) return "/admin";
  const first = OPERATIONAL_ROLES.find((role) => input.roles.includes(role));
  if (first) return workspaceHref(input.typeKey, first);
  return `/reporting/${input.typeKey}`;
}

export type ReportingPathContext = {
  typeKey: string;
  role: OperationalRole | "manage" | null;
};

export function reportingContextFromPath(pathname: string): ReportingPathContext | null {
  if (ADMIN_CONSOLE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return null;
  }
  for (const role of OPERATIONAL_ROLES) {
    const prefix = INTERNAL_ROLE_PREFIX[role];
    if (pathname === prefix || pathname.startsWith(`${prefix}/`)) {
      return { typeKey: INTERNAL_AUDITS, role };
    }
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return { typeKey: INTERNAL_AUDITS, role: "manage" };
  }
  const match = pathname.match(/^\/reporting\/([^/]+)(?:\/([^/]+))?\/?$/);
  if (!match || !isReportingType(match[1])) return null;
  const roleSeg = match[2];
  if (roleSeg && isOperationalRole(roleSeg)) {
    return { typeKey: match[1], role: roleSeg };
  }
  return { typeKey: match[1], role: null };
}

export function isOperationalUserRole(role: UserRole): role is OperationalRole {
  return isOperationalRole(role);
}
