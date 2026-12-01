import { AdminConsoleTabs } from "@/components/admin/admin-console-tabs";
import { AdminCreateActions } from "@/components/admin/admin-create-actions";
import { DepartmentUsersTable } from "@/components/admin/department-users-table";
import { requireRole } from "@/lib/auth/session";
import { getDepartments } from "@/lib/admin/departments-store";
import { db } from "@/lib/db";

export default async function AdminUsersPage() {
  const currentAdmin = await requireRole(["admin"]);
  const users = await db.profile.findMany({
    select: {
      id: true,
      fullName: true,
      isActive: true,
      email: true,
      roles: { select: { role: true } },
      reportingRoles: { select: { reportingType: true, role: true } },
    },
    orderBy: { fullName: "asc" },
  });

  const departments = (await getDepartments()).filter((item) => item.isActive);

  return (
    <section className="space-y-5">
      <div>
        <h1 className="text-3xl font-semibold">Адміністратор</h1>
        <p className="mt-1 text-base text-muted-foreground">
          Ролі призначаються окремо в межах кожного типу звітності. Приналежність до ССП залишається спільною для порталу.
        </p>
      </div>
      <AdminConsoleTabs active="users" />

      <AdminCreateActions
        departments={departments.map((department) => ({
          id: department.id,
          name: department.name,
        }))}
      />

      <DepartmentUsersTable
        departments={departments}
        users={users}
        currentAdminId={currentAdmin.id}
      />
    </section>
  );
}
