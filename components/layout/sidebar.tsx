"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import {
  Archive,
  BarChart3,
  CalendarRange,
  ChevronDown,
  ClipboardList,
  FolderOpen,
  LayoutDashboard,
  LineChart,
  PanelLeftClose,
  PanelLeftOpen,
  Shield,
  Target,
} from "lucide-react";

import { reportingContextFromPath } from "@/lib/reporting/catalog";
import { uk } from "@/lib/i18n/uk";
import {
  isPortalDashboardActive,
  isPortalReportsActiveListActive,
  isPortalReportsCompletedListActive,
  isPortalReportsLibraryActive,
  PORTAL_REPORTS_ACTIVE_HOME,
  PORTAL_REPORTS_COMPLETED_HOME,
} from "@/lib/reports-section";
import { cn } from "@/lib/utils";

const reportingIcons: Record<string, ComponentType<{ className?: string }>> = {
  internal_audits: ClipboardList,
  performance_indicators: LineChart,
  annual_planning: CalendarRange,
  quarterly_planning: BarChart3,
  audit_strategy_2026_2030: Target,
};

export type SidebarReportingItem = {
  key: string;
  href: string;
  label: string;
};

const reportsNavItems = [
  {
    href: PORTAL_REPORTS_ACTIVE_HOME,
    label: "Активні звіти",
    icon: FolderOpen as ComponentType<{ className?: string }>,
  },
  {
    href: PORTAL_REPORTS_COMPLETED_HOME,
    label: "Завершені звіти",
    icon: Archive as ComponentType<{ className?: string }>,
  },
] as const;

const isActivePath = (pathname: string, href: string) => {
  if (href === "/dashboard") return isPortalDashboardActive(pathname);
  if (href === PORTAL_REPORTS_ACTIVE_HOME) return isPortalReportsActiveListActive(pathname);
  if (href === PORTAL_REPORTS_COMPLETED_HOME) return isPortalReportsCompletedListActive(pathname);
  if (href === "/admin") {
    return (
      pathname === "/admin" ||
      pathname.startsWith("/admin/folders/") ||
      pathname.startsWith("/admin/recommendations/")
    );
  }
  return pathname === href || pathname.startsWith(`${href}/`);
};

const NAV_COLLAPSED_KEY = "editor-nav-collapsed";

const Item = ({
  href,
  label,
  icon: Icon,
  pathname,
  compact = false,
  collapsed = false,
  active,
}: {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  pathname: string;
  compact?: boolean;
  collapsed?: boolean;
  active?: boolean;
}) => {
  const isActive = active ?? isActivePath(pathname, href);
  return (
    <Link
      href={href}
      title={collapsed ? label : undefined}
      className={cn(
        "flex items-center border-b border-black py-2.5 text-base font-medium transition-colors",
        collapsed ? "justify-center px-2" : "gap-2.5 px-6",
        !collapsed && compact && "pl-12 text-sm font-normal",
        isActive ? "bg-[#eee6a5] text-foreground" : "text-foreground hover:bg-[#f2ecbe]",
      )}
    >
      <Icon className={cn("size-[1.125rem] shrink-0", !collapsed && compact && "size-4")} />
      {collapsed ? null : <span className="min-w-0 leading-snug">{label}</span>}
    </Link>
  );
};

export function Sidebar({
  isAdmin,
  canCollapse,
  reportingItems,
}: {
  isAdmin: boolean;
  canCollapse: boolean;
  reportingItems: SidebarReportingItem[];
}) {
  const pathname = usePathname();
  const reportingContext = reportingContextFromPath(pathname);
  const [reportsOpen, setReportsOpen] = useState(true);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (!canCollapse) return;
    setCollapsed(window.localStorage.getItem(NAV_COLLAPSED_KEY) === "1");
  }, [canCollapse]);

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      const next = !value;
      window.localStorage.setItem(NAV_COLLAPSED_KEY, next ? "1" : "0");
      return next;
    });
  };

  useEffect(() => {
    if (isPortalReportsLibraryActive(pathname)) setReportsOpen(true);
  }, [pathname]);

  return (
    <aside
      className={cn(
        "flex h-full shrink-0 flex-col bg-white text-sidebar-foreground transition-[width] duration-200",
        canCollapse && collapsed ? "w-16" : "w-[300px]",
      )}
    >
      <nav className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain border-r border-black">
        {canCollapse ? (
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            title={collapsed ? "Розгорнути меню" : "Згорнути меню"}
            className={cn(
              "flex h-11 items-center border-b border-black text-sm font-medium text-[#595959]",
              collapsed ? "justify-center px-2" : "gap-2.5 px-4",
            )}
          >
            {collapsed ? <PanelLeftOpen className="size-5 shrink-0" /> : <PanelLeftClose className="size-5 shrink-0" />}
            {collapsed ? null : <span>Згорнути меню</span>}
          </button>
        ) : null}
        <div>
          <Item
            href="/dashboard"
            label={uk.nav.dashboard}
            icon={LayoutDashboard}
            pathname={pathname}
            collapsed={canCollapse && collapsed}
          />
          <div>
            <button
              type="button"
              onClick={() => setReportsOpen((value) => !value)}
              title={canCollapse && collapsed ? uk.nav.reports : undefined}
              className={cn(
                "flex w-full items-center border-b border-black py-2.5 text-base font-medium text-foreground transition-colors hover:bg-[#f2ecbe]",
                canCollapse && collapsed ? "justify-center px-2" : "gap-2.5 px-6",
              )}
            >
              <ClipboardList className="size-[1.125rem] shrink-0" />
              {canCollapse && collapsed ? null : (
                <span className="min-w-0 flex-1 truncate text-left">{uk.nav.reports}</span>
              )}
              {canCollapse && collapsed ? null : (
                <ChevronDown
                  className={cn("size-[1.125rem] shrink-0 transition-transform", reportsOpen && "rotate-180")}
                />
              )}
            </button>
            {reportsOpen
              ? reportsNavItems.map((item) => (
                  <Item key={item.href} {...item} pathname={pathname} compact collapsed={canCollapse && collapsed} />
                ))
              : null}
          </div>
        </div>

        <div>
          {isAdmin ? (
            <Item
              href="/admin/users"
              label="Адміністратор"
              icon={Shield}
              pathname={pathname}
              collapsed={canCollapse && collapsed}
              active={pathname.startsWith("/admin/users") || pathname.startsWith("/admin/audit-log")}
            />
          ) : null}
          {reportingItems.map((item) => (
            <Item
              key={item.key}
              href={item.href}
              label={item.label}
              icon={reportingIcons[item.key] ?? ClipboardList}
              pathname={pathname}
              collapsed={canCollapse && collapsed}
              active={reportingContext?.typeKey === item.key}
            />
          ))}
        </div>
      </nav>
    </aside>
  );
}
