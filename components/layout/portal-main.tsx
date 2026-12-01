"use client";

import { usePathname } from "next/navigation";

import { PageFade } from "@/components/layout/page-fade";
import { ReportingRoleBar } from "@/components/layout/reporting-role-bar";
import type { RoleBarPill } from "@/lib/reporting/portal-access";
import { cn } from "@/lib/utils";

export function PortalMain({
  children,
  roleBars,
}: {
  children: React.ReactNode;
  roleBars: Record<string, RoleBarPill[]>;
}) {
  const pathname = usePathname();
  const recommendationPage = pathname.includes("/recommendations/");
  const editorCanvas =
    /\/editor\/folders\/[^/]+\/(?:recommendations\/|new$)/.test(pathname) ||
    /\/(?:admin|analyst|manager|ssp)\/recommendations\//.test(pathname) ||
    /\/admin\/folders\/[^/]+\/new$/.test(pathname);

  return (
    <main
      className={cn(
        "flex min-h-0 min-w-0 flex-1 flex-col",
        editorCanvas
          ? "overflow-hidden bg-white"
          : "overflow-x-auto overflow-y-auto p-5 xl:p-7 2xl:px-10 2xl:py-9",
        !editorCanvas && (recommendationPage ? "scrollbar-none" : "[scrollbar-gutter:stable]"),
      )}
    >
      <div
        className={cn(
          "mx-auto flex w-full min-w-0 max-w-full flex-col",
          editorCanvas && "h-full min-h-0 flex-1",
        )}
      >
        <div className={cn(editorCanvas && "px-5 pt-4 xl:px-7")}>
          <ReportingRoleBar bars={roleBars} />
        </div>
        <div className={cn(editorCanvas && "flex min-h-0 flex-1 flex-col")}>
          {editorCanvas ? children : <PageFade className="w-full min-w-0">{children}</PageFade>}
        </div>
      </div>
    </main>
  );
}
