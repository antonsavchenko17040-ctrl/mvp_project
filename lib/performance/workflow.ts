import type { PerformanceMeasureStatus } from "@prisma/client";

import { PerformanceError } from "@/lib/performance/errors";

/**
 * Дозволені переходи спільного статусу заходу.
 * Погодження керівником і верифікація аналітиком — різні статуси.
 * Повторне звітування після «Верифіковано» знову йде повним циклом.
 * Одна дія керівника призначеного ССП переводить спільний статус.
 */
const TRANSITIONS: Record<PerformanceMeasureStatus, PerformanceMeasureStatus[]> = {
  draft: ["in_progress"],
  in_progress: ["manager_review"],
  manager_review: ["analyst_review", "revision"],
  analyst_review: ["published", "revision"],
  revision: ["manager_review"],
  published: ["in_progress", "manager_review"],
};

export function canTransitionPerformanceStatus(
  from: PerformanceMeasureStatus,
  to: PerformanceMeasureStatus,
): boolean {
  return TRANSITIONS[from].includes(to);
}

export function assertPerformanceTransition(
  from: PerformanceMeasureStatus,
  to: PerformanceMeasureStatus,
): void {
  if (!canTransitionPerformanceStatus(from, to)) {
    throw new PerformanceError("Цей перехід статусу недоступний.");
  }
}

export function resultFieldsEditable(status: PerformanceMeasureStatus): boolean {
  return status === "in_progress" || status === "revision" || status === "published";
}
