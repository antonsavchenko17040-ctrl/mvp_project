import assert from "node:assert/strict";
import test from "node:test";

import { reportingContextFromPath, reportingTypeHref, workspaceHref } from "../lib/reporting/catalog";
import {
  canAccessReportingType,
  effectiveInternalRoles,
  normalizeAssignments,
  operationalGrantsForProfile,
  roleBarForType,
  sidebarReportingLinks,
} from "../lib/reporting/portal-access";

test("наявні ролі без нових призначень лишаються внутрішніми аудитами", () => {
  const assignments = normalizeAssignments(["editor", "analyst"], []);
  assert.deepEqual(assignments, [
    { reportingType: "internal_audits", role: "editor" },
    { reportingType: "internal_audits", role: "analyst" },
  ]);
  assert.deepEqual(effectiveInternalRoles(["editor", "analyst"], assignments), ["editor", "analyst"]);
});

test("роль адміністратора знімає операційні призначення", () => {
  const grants = [
    { reportingType: "internal_audits", role: "editor" },
    { reportingType: "performance_indicators", role: "analyst" },
  ];
  assert.deepEqual(operationalGrantsForProfile(grants, true), []);
  assert.deepEqual(operationalGrantsForProfile(grants, false), grants);
});

test("адміністратор не втрачає глобальний доступ, а чужий тип не відкриває внутрішні аудити", () => {
  const assignments = normalizeAssignments(["admin"], [
    { reportingType: "annual_planning", role: "manager" },
  ]);
  assert.deepEqual(effectiveInternalRoles(["admin"], assignments), ["admin"]);
  assert.equal(
    canAccessReportingType({ isAdmin: false, assignments, typeKey: "internal_audits", role: "editor" }),
    false,
  );
  assert.equal(
    canAccessReportingType({ isAdmin: true, assignments: [], typeKey: "quarterly_planning" }),
    true,
  );
});

test("меню показує лише призначені типи, а адміністратору — усі", () => {
  const userLinks = sidebarReportingLinks({
    isAdmin: false,
    assignments: [
      { reportingType: "internal_audits", role: "editor" },
      { reportingType: "internal_audits", role: "analyst" },
      { reportingType: "performance_indicators", role: "manager" },
    ],
  });
  assert.deepEqual(
    userLinks.map((item) => item.key),
    ["internal_audits", "performance_indicators"],
  );
  assert.equal(userLinks[0]?.href, "/editor");
  assert.equal(userLinks[1]?.href, "/performance/manager");

  const adminLinks = sidebarReportingLinks({ isAdmin: true, assignments: [] });
  assert.equal(adminLinks.length, 5);
  assert.equal(adminLinks[0]?.href, "/admin");
});

test("адміністратор у кожному типі бачить лише адміністрування", () => {
  const assignments = [
    { reportingType: "internal_audits", role: "editor" as const },
    { reportingType: "performance_indicators", role: "ssp" as const },
  ];
  for (const typeKey of ["internal_audits", "performance_indicators", "annual_planning"]) {
    const pills = roleBarForType({ typeKey, isAdmin: true, assignments });
    assert.deepEqual(
      pills.map((pill) => pill.key),
      ["manage"],
    );
    assert.equal(pills[0]?.label, "Адміністрування");
  }
});

test("перемикач ролей внутрішніх аудитів містить лише призначені ролі", () => {
  const pills = roleBarForType({
    typeKey: "internal_audits",
    isAdmin: false,
    assignments: [
      { reportingType: "internal_audits", role: "ssp" },
      { reportingType: "annual_planning", role: "editor" },
    ],
  });
  assert.deepEqual(
    pills.map((pill) => pill.key),
    ["ssp"],
  );
  assert.equal(pills[0]?.href, "/ssp");
});

test("шлях робочої області визначає тип і роль", () => {
  assert.deepEqual(reportingContextFromPath("/editor/folders/1"), {
    typeKey: "internal_audits",
    role: "editor",
  });
  assert.equal(reportingContextFromPath("/admin/users"), null);
  assert.equal(reportingContextFromPath("/dashboard"), null);
  assert.deepEqual(reportingContextFromPath("/reporting/annual_planning/analyst"), {
    typeKey: "annual_planning",
    role: "analyst",
  });
  assert.equal(reportingTypeHref({ typeKey: "internal_audits", isAdmin: true, roles: ["editor"] }), "/admin");
  assert.equal(workspaceHref("quarterly_planning", "ssp"), "/reporting/quarterly_planning/ssp");
  assert.deepEqual(reportingContextFromPath("/performance/editor/years/2026/measures/abc"), {
    typeKey: "performance_indicators",
    role: "editor",
  });
  assert.deepEqual(reportingContextFromPath("/performance/admin"), {
    typeKey: "performance_indicators",
    role: "manage",
  });
  assert.deepEqual(reportingContextFromPath("/admin"), {
    typeKey: "internal_audits",
    role: "manage",
  });
  assert.equal(workspaceHref("performance_indicators", "manage"), "/performance/admin");
});
