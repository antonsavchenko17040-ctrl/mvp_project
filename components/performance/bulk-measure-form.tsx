"use client";

import { useState } from "react";

import { SspUnitMultiSelect } from "@/components/ssp-unit-multi-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type GroupOption = { id: string; title: string; position: number };
type DepartmentOption = { id: string; name: string };

export function BulkMeasureForm({
  action,
  role,
  year,
  groups,
  departments,
}: {
  action: (formData: FormData) => void;
  role: string;
  year: number;
  groups: GroupOption[];
  departments: DepartmentOption[];
}) {
  const [rows, setRows] = useState<string[]>(() => [crypto.randomUUID()]);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="role" value={role} />
      <input type="hidden" name="year" value={year} />
      {rows.map((key, index) => (
        <fieldset key={key} className="space-y-3 rounded-2xl border border-black p-4">
          <legend className="px-1 text-sm font-semibold">Рядок {index + 1}</legend>
          <input type="hidden" name="row_key" value={key} />
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-medium">Група заходів</span>
              <select
                name={`group_${key}`}
                className="h-11 w-full rounded-md border border-input bg-background px-3 text-base"
                defaultValue=""
              >
                <option value="">Нова група</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.position}. {group.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-medium">Назва нової групи</span>
              <Input name={`new_group_${key}`} placeholder="Якщо групу ще не створено" />
            </label>
          </div>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Заходи / напрями діяльності</span>
            <Textarea name={`activity_${key}`} rows={3} />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium">Критерії оцінки ефективності</span>
            <Textarea name={`criteria_${key}`} rows={3} />
          </label>
          <div className="space-y-1">
            <p className="text-sm font-medium">Відповідальний підрозділ</p>
            <SspUnitMultiSelect id={`ssp-${key}`} name={`ssp_${key}`} departments={departments} />
          </div>
          {rows.length > 1 ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => setRows((current) => current.filter((item) => item !== key))}
            >
              Видалити рядок
            </Button>
          ) : null}
        </fieldset>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => setRows((current) => [...current, crypto.randomUUID()])}>
          Додати рядок
        </Button>
        <Button type="submit" name="intent" value="draft" variant="outline" formNoValidate>
          Зберегти як чернетку
        </Button>
        <Button type="submit" name="intent" value="assign" className="bg-[#3a6fb8] hover:bg-[#2f5e9a]">
          Зберегти та призначити
        </Button>
      </div>
    </form>
  );
}
