import { PrismaClient, UserRole } from "@prisma/client";

const db = new PrismaClient();

/**
 * Відновлює ролі зі знімка ReportingAccessRoleBackup.
 * Не змінює паролі, підрозділи, папки, рекомендації, журнал і призначення інших типів звітності.
 * Призначення «Внутрішніх аудитів» будуються наново з цього знімка.
 */
async function main() {
  const backup = await db.reportingAccessRoleBackup.findMany();
  if (backup.length === 0) {
    throw new Error("Знімок ролей порожній. Відновлення скасовано.");
  }

  const profileIds = [...new Set(backup.map((row) => row.profileId))];
  await db.$transaction(async (tx) => {
    for (const profileId of profileIds) {
      const rows = backup.filter((row) => row.profileId === profileId);
      await tx.profileRole.deleteMany({ where: { profileId } });
      await tx.profileRole.createMany({
        data: rows.map((row) => ({ profileId, role: row.role as UserRole })),
        skipDuplicates: true,
      });
      await tx.profileReportingRole.deleteMany({
        where: { profileId, reportingType: "internal_audits" },
      });
      const operational = rows.filter((row) => row.role !== "admin");
      if (operational.length > 0) {
        await tx.profileReportingRole.createMany({
          data: operational.map((row) => ({
            profileId,
            reportingType: "internal_audits",
            role: row.role as UserRole,
          })),
          skipDuplicates: true,
        });
      }
    }
  });
  console.log(`Відновлено ролі для ${profileIds.length} користувачів.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
