import assert from "node:assert/strict";
import test from "node:test";

import { PerformanceError } from "../lib/performance/errors";
import { calendarYearInKyiv, parseDepartmentIds, performanceMeasureNumber } from "../lib/performance/labels";
import { assertPerformanceTransition, canTransitionPerformanceStatus } from "../lib/performance/workflow";

test("номер заходу стабільний і не залежить від позиції у відфільтрованому списку", () => {
  assert.equal(performanceMeasureNumber(2, 3), "2.3");
});

test("погодження і верифікація не зливаються в один статус", () => {
  assert.equal(canTransitionPerformanceStatus("manager_review", "analyst_review"), true);
  assert.equal(canTransitionPerformanceStatus("manager_review", "published"), false);
  assert.equal(canTransitionPerformanceStatus("analyst_review", "published"), true);
  assert.equal(canTransitionPerformanceStatus("published", "manager_review"), true);
  assert.equal(canTransitionPerformanceStatus("draft", "published"), false);
  assert.throws(() => assertPerformanceTransition("revision", "published"), PerformanceError);
});

test("рік рахується за київським календарем", () => {
  const year = calendarYearInKyiv(new Date("2026-12-31T22:30:00.000Z"));
  assert.equal(year, 2027);
});

test("ідентифікатори підрозділів читаються з JSON", () => {
  assert.deepEqual(parseDepartmentIds('["a","a"," b "]'), ["a", "b"]);
  assert.deepEqual(parseDepartmentIds("ні"), []);
});
