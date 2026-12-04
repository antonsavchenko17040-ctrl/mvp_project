import Link from "next/link";
import { CircleCheck, Eye, FileText, TriangleAlert } from "lucide-react";

import type { RecommendationStatus } from "@prisma/client";

import { cn } from "@/lib/utils";

export type AuditFolderCardFolderBase = {
  id: string;
  title: string;
  year: number;
  archivedAt?: Date | string | null;
};

export type AuditFolderCardWorkflowFolder = AuditFolderCardFolderBase & {
  recommendations: { status: RecommendationStatus }[];
};

export type AuditFolderCardExecutionFolder = AuditFolderCardFolderBase & {
  recommendations: {
    status?: RecommendationStatus | string;
    progressReport?: string | null;
    executionIndicator?: string | null;
  }[];
};

export type AuditFolderCardFolder = AuditFolderCardWorkflowFolder | AuditFolderCardExecutionFolder;

type AuditFolderCardProps =
  | { folder: AuditFolderCardWorkflowFolder; href: string; variant?: "workflow" }
  | { folder: AuditFolderCardExecutionFolder; href: string; variant: "execution" };

const STATUS_ROWS: ReadonlyArray<{
  key: "draft" | "inProgress" | "review" | "revision" | "verified";
  label: string;
  statuses: readonly string[];
}> = [
  { key: "draft", label: "Чернетка", statuses: ["draft", "ssp_draft"] },
  { key: "inProgress", label: "У роботі", statuses: ["in_progress"] },
  { key: "review", label: "На перевірці", statuses: ["manager_review", "on_review"] },
  { key: "revision", label: "Доопрацювання", statuses: ["revision"] },
  { key: "verified", label: "Верифіковано", statuses: ["published"] },
];

function countStatuses(recommendations: { status?: string | null }[]) {
  return STATUS_ROWS.map((row) => ({
    ...row,
    count: recommendations.filter((item) => item.status != null && row.statuses.includes(item.status)).length,
  }));
}

function InProgressIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0" aria-hidden>
      <circle
        cx="12"
        cy="12"
        r="8"
        fill="none"
        stroke="#0069aa"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray="38 16"
        transform="rotate(40 12 12)"
      />
    </svg>
  );
}

function StatusIcon({ rowKey }: { rowKey: (typeof STATUS_ROWS)[number]["key"] }) {
  if (rowKey === "draft") return <FileText className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />;
  if (rowKey === "inProgress") return <InProgressIcon />;
  if (rowKey === "review") return <Eye className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />;
  if (rowKey === "revision") return <TriangleAlert className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />;
  return <CircleCheck className="size-5 shrink-0" strokeWidth={1.75} aria-hidden />;
}

export function AuditFolderCard({ folder, href }: AuditFolderCardProps) {
  const total = folder.recommendations.length;
  const rows = countStatuses(folder.recommendations);

  return (
    <Link href={href} className="group block h-full min-h-0 rounded-[20px] focus-visible:outline-none">
      <article
        className={cn(
          "flex h-full min-h-0 flex-col rounded-[20px] border border-black bg-white px-4 py-4 font-sans text-black",
          "transition-colors duration-150",
          "hover:bg-[#fef5ca] group-hover:bg-[#fef5ca] group-focus-visible:bg-[#fef5ca]",
        )}
      >
        <div className="flex items-start gap-3">
          <FileText className="mt-0.5 size-6 shrink-0" strokeWidth={1.75} aria-hidden />
          <div className="min-w-0">
            <h3 className="text-[20px] font-semibold leading-[1.25]">{folder.title}</h3>
            <p className="mt-2.5">
              <span className="inline-flex h-7 items-center rounded-full border border-neutral-800 px-3 text-[14px] font-medium leading-none">
                {folder.year}
              </span>
            </p>
          </div>
        </div>

        <div className="mt-4 flex items-baseline justify-between gap-3">
          <p className="text-[16px] font-normal leading-snug">Кількість рекомендацій:</p>
          <p className="text-[26px] font-semibold leading-none">{total}</p>
        </div>

        <ul className="mt-3">
          {rows.map((row) => (
            <li key={row.key} className="flex items-center gap-3 border-t border-[#c0c0c0] py-2.5">
              <StatusIcon rowKey={row.key} />
              <span className="min-w-0 flex-1 text-[16px] font-normal leading-snug">{row.label}</span>
              <span className="text-[16px] font-semibold leading-none">{row.count}</span>
            </li>
          ))}
        </ul>
      </article>
    </Link>
  );
}
