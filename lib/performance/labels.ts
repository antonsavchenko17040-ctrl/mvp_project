import type { PerformanceMeasureStatus } from "@prisma/client";

export const PERFORMANCE_STATUS_LABELS: Record<PerformanceMeasureStatus, string> = {
  draft: "Чернетка",
  in_progress: "Очікує виконання",
  manager_review: "На погодженні",
  analyst_review: "На верифікації",
  revision: "Доопрацювання",
  published: "Верифіковано",
};

export function performanceStatusLabel(status: string | null | undefined): string {
  if (!status) return "—";
  return PERFORMANCE_STATUS_LABELS[status as PerformanceMeasureStatus] ?? status;
}

/** Стабільний номер у межах групи. Не залежить від фільтра чи сортування на екрані. */
export function performanceMeasureNumber(groupPosition: number, measurePosition: number): string {
  return `${groupPosition}.${measurePosition}`;
}

export function calendarYearInKyiv(date = new Date()): number {
  const year = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Kyiv",
    year: "numeric",
  })
    .formatToParts(date)
    .find((part) => part.type === "year")?.value;
  return Number(year);
}

export function parseDepartmentIds(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.map((item) => String(item).trim()).filter(Boolean))];
  } catch {
    return [];
  }
}
