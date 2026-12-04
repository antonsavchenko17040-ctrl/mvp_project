"use client";

import { useState } from "react";

import {
  createDepartmentAction,
  createUserAccount,
} from "@/app/(portal)/(admin)/admin/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ROLE_LABEL_UK } from "@/lib/auth/roles";
import { OPERATIONAL_ROLES, REPORTING_TYPES } from "@/lib/reporting/catalog";
import { cn } from "@/lib/utils";

const yellowButtonClass =
  "rounded-3xl border border-black/10 bg-[#e8d773] px-4 text-sm font-semibold text-black hover:bg-[#dcca64] sm:text-base";

type DepartmentOption = { id: string; name: string };

type AdminCreateActionsProps = {
  departments: DepartmentOption[];
};

export function AdminCreateActions({ departments }: AdminCreateActionsProps) {
  const [userOpen, setUserOpen] = useState(false);
  const [departmentOpen, setDepartmentOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [selectedGrants, setSelectedGrants] = useState<Set<string>>(() => new Set());

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
        <Button
          type="button"
          className={cn("h-9 sm:h-10", yellowButtonClass)}
          onClick={() => setUserOpen(true)}
        >
          + Створити користувача
        </Button>
        <Button
          type="button"
          variant="outline"
          className="h-9 rounded-3xl border-black/15 bg-white px-4 text-sm font-semibold sm:h-10 sm:text-base"
          onClick={() => setDepartmentOpen(true)}
        >
          + Створити ССП
        </Button>
      </div>

      <Dialog
        open={userOpen}
        onOpenChange={(open) => {
          setUserOpen(open);
          if (!open) {
            setIsAdmin(false);
            setSelectedGrants(new Set());
          }
        }}
      >
        <DialogContent
          className="max-h-[85vh] gap-5 overflow-y-auto p-5 sm:max-w-xl sm:p-6"
          overlayClassName="bg-black/45 backdrop-blur-[1px]"
        >
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold">Додати нового користувача</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            action={async (formData) => {
              await createUserAccount(formData);
              setUserOpen(false);
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="full_name">Повне ПІБ <span className="text-destructive" title="Обов’язкове поле">*</span></Label>
              <Input
                id="full_name"
                name="full_name"
                placeholder="Напр. Шевченко Тарас"
                required
                className="h-10"
              />
            </div>
            <input type="hidden" name="access_form" value="reporting" />
            <label className="flex cursor-pointer items-center gap-2 text-sm">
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
              <span className="text-muted-foreground">глобальний доступ до всіх типів звітності</span>
            </label>
            <div className="space-y-2">
              <Label>Ролі в межах типу звітності</Label>
              {REPORTING_TYPES.map((type) => (
                <fieldset key={type.key} className="rounded-md border border-black/15 px-3 py-2">
                  <legend className="px-1 text-sm font-semibold">{type.label}</legend>
                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                    {OPERATIONAL_ROLES.map((role) => {
                      const grantKey = `${type.key}:${role}`;
                      return (
                        <label
                          key={role}
                          className={cn(
                            "flex items-center gap-2 text-sm",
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
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="create_user_department">ССП <span className="text-destructive" title="Обов’язкове поле">*</span></Label>
              <select
                id="create_user_department"
                name="department_id"
                required
                defaultValue=""
                className="flex h-10 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <option value="" disabled>
                  Оберіть ССП
                </option>
                {departments.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="email">Логін <span className="text-destructive" title="Обов’язкове поле">*</span></Label>
              <Input
                id="email"
                name="email"
                type="text"
                placeholder="Введіть логін..."
                required
                className="h-10"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password_hint">Пароль <span className="ml-1 text-sm font-normal text-muted-foreground">(необов’язково / авто)</span></Label>
              <Input id="password_hint" value="Генерується автоматично" disabled className="h-10" />
            </div>
            <Button type="submit" className={cn("h-10 w-full sm:w-auto", yellowButtonClass)}>
              + Створити
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={departmentOpen} onOpenChange={setDepartmentOpen}>
        <DialogContent
          className="gap-5 p-5 sm:max-w-md sm:p-6"
          overlayClassName="bg-black/45 backdrop-blur-[1px]"
        >
          <DialogHeader>
            <DialogTitle className="text-xl font-semibold">Додати новий підрозділ</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            action={async (formData) => {
              await createDepartmentAction(formData);
              setDepartmentOpen(false);
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="department_name">Назва підрозділу <span className="text-destructive" title="Обов’язкове поле">*</span></Label>
              <Input id="department_name" name="name" placeholder="Назва..." required className="h-10" />
            </div>
            <Button
              type="submit"
              className="h-10 min-w-32 w-full bg-[#c9ccf3] text-white hover:bg-[#b5b9ea] sm:w-auto"
            >
              + Додати
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
