"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { reportingContextFromPath, reportingTypeDefinition } from "@/lib/reporting/catalog";
import type { RoleBarPill } from "@/lib/reporting/portal-access";
import { cn } from "@/lib/utils";

export function ReportingRoleBar({
  bars,
}: {
  bars: Record<string, RoleBarPill[]>;
}) {
  const pathname = usePathname();
  const context = reportingContextFromPath(pathname);
  if (!context) return null;
  const definition = reportingTypeDefinition(context.typeKey);
  if (!definition) return null;
  const pills = bars[context.typeKey] ?? [];
  const activeKey = context.role;

  return (
    <div className="mb-5 border-b border-black/15 pb-4">
      <h1 className="text-[1.75rem] font-semibold leading-tight">{definition.label}</h1>
      {pills.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {pills.map((pill) => {
            const active = pill.key === activeKey;
            return (
              <Link
                key={pill.key}
                href={pill.href}
                className={cn(
                  "inline-flex h-10 items-center rounded-md border border-black/20 px-4 text-base font-medium",
                  active ? "bg-[#eee6a5] text-foreground" : "bg-white text-foreground hover:bg-[#f2ecbe]",
                )}
                aria-current={active ? "page" : undefined}
              >
                {pill.label}
              </Link>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
