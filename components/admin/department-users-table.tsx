"use client";

import { Fragment, useMemo, useState } from "react";
import { Search, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  assignDepartmentMemberAction,
  deleteUserAccount,
  removeDepartmentMemberAction,
  saveReportingAccess,
} from "@/app/(portal)/(admin)/admin/actions";
import { DepartmentSectionHeader } from "@/components/admin/department-section-header";
import { GenerateUserPasswordButton } from "@/components/admin/generate-user-password-button";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ROLE_LABEL_UK } from "@/lib/auth/roles";
import { formatPortalRoleSummary } from "@/lib/reporting/portal-access";
import { OPERATIONAL_ROLES, REPORTING_TYPES } from "@/lib/reporting/catalog";
import type { ReportingAssignment, UserRole } from "@/lib/types";
import { dataTable, dataTableClassName, dataTableCols, dataTableWrapClassName } from "@/lib/ui/data-table";
import { cn } from "@/lib/utils";

function matchesNameQuery(user: { fullName: string | null }, query: string) {
  if (!query) return true;
  return (user.fullName ?? "").toLocaleLowerCase("uk").includes(query);
}

type TableUser = {
  id: string;
  fullName: string | null;
  isActive: boolean;
  email: string;
  roles: Array<{ role: string }>;
  reportingRoles: Array<{ reportingType: string; role: string }>;
};

type TableDepartment = {
  id: string;
  name: string;
  memberIds: string[];
};

type DepartmentUsersTableProps = {
  departments: TableDepartment[];
  users: TableUser[];
  currentAdminId: string;
};

function assignmentsOf(user: TableUser): ReportingAssignment[] {
  return user.reportingRoles.flatMap((item) =>
    item.role === "editor" || item.role === "ssp" || item.role === "manager" || item.role === "analyst"
      ? [{ reportingType: item.reportingType, role: item.role }]
      : [],
  );
}

function roleSnapshotValue(admin: boolean, grants: Iterable<string>) {
  return `${admin ? "1" : "0"}:${[...grants].sort().join("|")}`;
}

function roleSnapshot(user: TableUser) {
  const admin = user.roles.some((item) => item.role === "admin");
  const grants = admin ? [] : user.reportingRoles.map((item) => `${item.reportingType}:${item.role}`);
  return roleSnapshotValue(admin, grants);
}

function grantsFromUser(user: TableUser) {
  const admin = user.roles.some((item) => item.role === "admin");
  if (admin) return new Set<string>();
  return new Set(user.reportingRoles.map((item) => `${item.reportingType}:${item.role}`));
}

function UserRowCells({
  user,
  currentAdminId,
  departmentId,
  rowKey,
  onSaved,
}: {
  user: TableUser;
  currentAdminId: string;
  departmentId?: string;
  rowKey: string;
  onSaved: (userId: string, isAdmin: boolean, grants: string[]) => void;
}) {
  const serverSnapshot = roleSnapshot(user);
  const [seenServerSnapshot, setSeenServerSnapshot] = useState(serverSnapshot);
  const [isAdmin, setIsAdmin] = useState(() => user.roles.some((item) => item.role === "admin"));
  const [selectedGrants, setSelectedGrants] = useState<Set<string>>(() => grantsFromUser(user));
  const [formEpoch, setFormEpoch] = useState(0);
  if (seenServerSnapshot !== serverSnapshot) {
    setSeenServerSnapshot(serverSnapshot);
    setIsAdmin(user.roles.some((item) => item.role === "admin"));
    setSelectedGrants(grantsFromUser(user));
  }

  return (
    <>
      <td className={dataTable.cell}>
        <p className="font-medium">{user.fullName ?? "Без імені"}</p>
        <p className="text-xs text-muted-foreground">{user.email}</p>
        {!user.isActive ? <p className="text-xs text-destructive">Деактивований</p> : null}
      </td>
      <td className={dataTable.cell}>
        <p className="font-mono text-sm">{user.email}</p>
      </td>
      <td className={dataTable.cell}>
        <form
          className="space-y-2"
          onReset={() => setFormEpoch((epoch) => epoch + 1)}
          action={async (formData) => {
            await saveReportingAccess(formData);
            const admin = formData.get("is_admin") === "on";
            const grants = admin ? [] : formData.getAll("grant").map(String);
            toast.success("Ролі збережено.");
            onSaved(user.id, admin, grants);
            window.setTimeout(() => setFormEpoch((epoch) => epoch + 1), 300);
          }}
        >
          <div key={formEpoch} className="space-y-2">
          <input type="hidden" name="user_id" value={user.id} />
          <input type="hidden" name="access_form" value="reporting" />
          <label className="flex cursor-pointer items-center gap-1.5 text-sm font-medium">
            <input
              type="checkbox"
              name="is_admin"
              checked={isAdmin}
              onChange={(event) => {
                const next = event.target.checked;
                setIsAdmin(next);
                if (next) setSelectedGrants(new Set());
              }}
            />
            {ROLE_LABEL_UK.admin}
          </label>
          {REPORTING_TYPES.map((type) => (
            <fieldset key={`${rowKey}-${type.key}`} className="rounded-md border border-black/15 px-2 py-1.5">
              <legend className="px-1 text-xs font-semibold">{type.label}</legend>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {OPERATIONAL_ROLES.map((role) => {
                  const grantKey = `${type.key}:${role}`;
                  return (
                    <label
                      key={role}
                      className={cn(
                        "flex items-center gap-1.5 text-sm leading-tight",
                        isAdmin ? "cursor-not-allowed opacity-50" : "cursor-pointer",
                      )}
                    >
                      <input
                        type="checkbox"
                        name="grant"
                        value={grantKey}
                        checked={!isAdmin && selectedGrants.has(grantKey)}
                        disabled={isAdmin}
                        onChange={(event) => {
                          setSelectedGrants((current) => {
                            const next = new Set(current);
                            if (event.target.checked) next.add(grantKey);
                            else next.delete(grantKey);
                            return next;
                          });
                        }}
                      />
                      {ROLE_LABEL_UK[role]}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <Button type="submit" variant="outline" size="sm">
            Зберегти
          </Button>
          </div>
        </form>
      </td>
      <td className={cn(dataTable.cell, "text-center")}>
        <div className="inline-flex items-center justify-center gap-2">
          <GenerateUserPasswordButton userId={user.id} />
          <form action={deleteUserAccount} className="inline-flex">
            <input type="hidden" name="user_id" value={user.id} />
            <input type="hidden" name="current_admin_id" value={currentAdminId} />
            <Button
              type="submit"
              variant="ghost"
              size="icon"
              disabled={user.id === currentAdminId}
              title={
                user.id === currentAdminId
                  ? "Неможливо видалити власний обліковий запис"
                  : "Видалити користувача"
              }
              className="text-destructive hover:text-destructive"
            >
              <Trash2 className="size-4" />
            </Button>
          </form>
          {departmentId ? (
            <form action={removeDepartmentMemberAction} className="inline-flex">
              <input type="hidden" name="department_id" value={departmentId} />
              <input type="hidden" name="profile_id" value={user.id} />
              <button
                type="submit"
                className="inline-flex size-9 items-center justify-center rounded-md text-xl leading-none text-[#8a97bf] hover:bg-muted hover:text-destructive"
                title="Прибрати з підрозділу"
                aria-label={`Прибрати ${user.fullName ?? user.email} з підрозділу`}
              >
                ×
              </button>
            </form>
          ) : null}
        </div>
      </td>
    </>
  );
}

/** Єдина таблиця «Склад підрозділів» з керуванням користувачами по секціях. */
export function DepartmentUsersTable({
  departments,
  users,
  currentAdminId,
}: DepartmentUsersTableProps) {
  const [search, setSearch] = useState("");
  const [savedAccess, setSavedAccess] = useState<Record<string, { isAdmin: boolean; grants: string[] }>>({});
  const [rowEpoch, setRowEpoch] = useState<Record<string, number>>({});
  const query = search.trim().toLocaleLowerCase("uk");

  function accessFor(user: TableUser): TableUser {
    const saved = savedAccess[user.id];
    if (!saved) return user;
    return {
      ...user,
      roles: saved.isAdmin ? [{ role: "admin" }] : user.roles.filter((item) => item.role !== "admin"),
      reportingRoles: saved.grants.map((grant) => {
        const [reportingType, role] = grant.split(":");
        return { reportingType, role };
      }),
    };
  }

  function rememberAccess(userId: string, isAdmin: boolean, grants: string[]) {
    setSavedAccess((current) => ({ ...current, [userId]: { isAdmin, grants } }));
    window.setTimeout(() => {
      setRowEpoch((current) => ({ ...current, [userId]: (current[userId] ?? 0) + 1 }));
    }, 300);
  }

  const userMap = useMemo(() => new Map(users.map((user) => [user.id, user])), [users]);
  const assignedIds = useMemo(
    () => new Set(departments.flatMap((department) => department.memberIds)),
    [departments],
  );
  const activeUsers = useMemo(() => users.filter((user) => user.isActive), [users]);
  const unassignedUsers = useMemo(
    () =>
      users
        .filter((user) => !assignedIds.has(user.id))
        .filter((user) => matchesNameQuery(user, query)),
    [users, assignedIds, query],
  );
  const visibleDepartments = useMemo(
    () =>
      departments
        .map((department) => {
          const members = department.memberIds
            .map((memberId) => userMap.get(memberId))
            .filter((member): member is TableUser => Boolean(member))
            .filter((member) => matchesNameQuery(member, query));
          return { department, members };
        })
        .filter(({ members }) => !query || members.length > 0),
    [departments, userMap, query],
  );
  const colSpan = 4;
  const hasRows = visibleDepartments.length > 0 || unassignedUsers.length > 0;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
        <CardTitle>Склад підрозділів</CardTitle>
        <div className="relative w-full min-w-[12rem] sm:w-72 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Пошук за іменем…"
            aria-label="Пошук користувача за іменем"
            className="h-9 rounded-3xl bg-white pl-8 sm:h-10"
          />
        </div>
      </CardHeader>
      <CardContent>
        <div className={dataTableWrapClassName()}>
          <table className={dataTableClassName(dataTableCols.recommendationTableMin)}>
            <tbody>
              {!hasRows ? (
                <tr className={dataTable.bodyRowFluid}>
                  <td className={dataTable.emptyCell} colSpan={colSpan}>
                    {query
                      ? "Користувачів із таким іменем не знайдено."
                      : "Немає підрозділів і користувачів для відображення."}
                  </td>
                </tr>
              ) : null}

              {visibleDepartments.map(({ department, members }) => {
                const availableUsers = activeUsers.filter(
                  (user) => !department.memberIds.includes(user.id),
                );

                return (
                  <Fragment key={department.id}>
                    <tr className={dataTable.bodyRowFluid}>
                      <td colSpan={colSpan} className={cn(dataTable.cellFluid, "bg-[#f5f7fa] py-3")}>
                        <DepartmentSectionHeader
                          departmentId={department.id}
                          name={department.name}
                          memberCount={
                            query
                              ? members.length
                              : department.memberIds.filter((id) => userMap.has(id)).length
                          }
                        />
                      </td>
                    </tr>

                    {members.length === 0 ? (
                      <tr className={dataTable.bodyRowFluid}>
                        <td
                          colSpan={colSpan}
                          className={cn(dataTable.cellFluid, "text-sm text-muted-foreground")}
                        >
                          Немає призначених співробітників
                        </td>
                      </tr>
                    ) : (
                      members.map((member) => {
                        const rowKey = `${department.id}-${member.id}`;
                        return (
                          <tr
                            key={rowKey}
                            className={cn(dataTable.bodyRow, dataTable.rowHover, "align-middle")}
                          >
                            <UserRowCells
                              key={`${rowKey}-${rowEpoch[member.id] ?? 0}`}
                              user={accessFor(member)}
                              currentAdminId={currentAdminId}
                              departmentId={department.id}
                              rowKey={rowKey}
                              onSaved={rememberAccess}
                            />
                          </tr>
                        );
                      })
                    )}

                    {!query ? (
                      <tr className={dataTable.bodyRowFluid}>
                        <td colSpan={colSpan} className={dataTable.cellFluid}>
                          <form
                            action={assignDepartmentMemberAction}
                            className="flex max-w-3xl flex-col gap-2 sm:flex-row sm:items-center"
                          >
                            <input type="hidden" name="department_id" value={department.id} />
                            <select
                              name="profile_id"
                              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                              defaultValue=""
                              required
                            >
                              <option value="">-- Оберіть користувача --</option>
                              {availableUsers.map((user) => {
                                const shown = accessFor(user);
                                return (
                                <option key={user.id} value={user.id}>
                                  {`${shown.fullName ?? "Без імені"} (${formatPortalRoleSummary(
                                    shown.roles.map((role) => role.role as UserRole),
                                    assignmentsOf(shown),
                                  )})`}
                                </option>
                                );
                              })}
                            </select>
                            <Button type="submit" variant="secondary" className="shrink-0">
                              Додати
                            </Button>
                          </form>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}

              {unassignedUsers.length > 0 ? (
                <Fragment key="unassigned">
                  <tr className={dataTable.bodyRowFluid}>
                    <td colSpan={colSpan} className={cn(dataTable.cellFluid, "bg-[#f5f7fa] py-3")}>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-base font-semibold">Без підрозділу</p>
                        <span className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
                          {unassignedUsers.length} співроб.
                        </span>
                      </div>
                    </td>
                  </tr>
                  {unassignedUsers.map((user) => {
                    const rowKey = `unassigned-${user.id}`;
                    return (
                      <tr
                        key={rowKey}
                        className={cn(dataTable.bodyRow, dataTable.rowHover, "align-middle")}
                      >
                        <UserRowCells
                          key={`${rowKey}-${rowEpoch[user.id] ?? 0}`}
                          user={accessFor(user)}
                          currentAdminId={currentAdminId}
                          rowKey={rowKey}
                          onSaved={rememberAccess}
                        />
                      </tr>
                    );
                  })}
                </Fragment>
              ) : null}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
