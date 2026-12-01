import Link from "next/link";

import { cn } from "@/lib/utils";

export function AdminConsoleTabs({ active }: { active: "users" | "audit" | "departments" }) {
  const tabs = [
    { key: "users" as const, href: "/admin/users", label: "Користувачі" },
    { key: "audit" as const, href: "/admin/audit-log", label: "Журнал змін" },
  ];

  return (
    <div className="flex flex-wrap gap-2 border-b border-black/20 pb-3">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          className={cn(
            "inline-flex h-10 items-center rounded-md border border-black/20 px-4 text-base font-medium",
            active === tab.key ? "bg-[#eee6a5]" : "bg-white hover:bg-[#f2ecbe]",
          )}
          aria-current={active === tab.key ? "page" : undefined}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  );
}
