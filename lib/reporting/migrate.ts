import { db } from "@/lib/db";

import { INTERNAL_AUDITS } from "@/lib/reporting/catalog";

let migration: Promise<void> | null = null;

/**
 * Ідемпотентний перенос наявних ролей у «Внутрішні аудити».
 * Не змінює облікові записи, паролі, підрозділи, папки, рекомендації, журнал і сповіщення.
 * Рядки ProfileRole лишаються: для адміністратора це джерело глобальної ролі,
 * для інших ролей — узгодження з призначеннями внутрішніх аудитів під час збереження.
 * Перед першим переносом знімок ProfileRole пишеться в ReportingAccessRoleBackup і більше не перезаписується.
 */
export function ensureReportingAccessMigrated(): Promise<void> {
  if (!migration) {
    migration = runMigration().catch((error) => {
      migration = null;
      throw error;
    });
  }
  return migration;
}

async function ensureTables() {
  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "ProfileReportingRole" (
      "id" TEXT NOT NULL,
      "profileId" TEXT NOT NULL,
      "reportingType" TEXT NOT NULL,
      "role" "UserRole" NOT NULL,
      CONSTRAINT "ProfileReportingRole_pkey" PRIMARY KEY ("id"),
      CONSTRAINT "ProfileReportingRole_profileId_fkey"
        FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE
    );
  `);
  await db.$executeRawUnsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "ProfileReportingRole_profileId_reportingType_role_key"
      ON "ProfileReportingRole"("profileId", "reportingType", "role");
  `);
  await db.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "ProfileReportingRole_profileId_idx" ON "ProfileReportingRole"("profileId");
  `);
  await db.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "ProfileReportingRole_reportingType_idx" ON "ProfileReportingRole"("reportingType");
  `);
  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "ReportingAccessRoleBackup" (
      "id" TEXT NOT NULL,
      "profileId" TEXT NOT NULL,
      "role" "UserRole" NOT NULL,
      "backedUpAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "ReportingAccessRoleBackup_pkey" PRIMARY KEY ("id")
    );
  `);
  await db.$executeRawUnsafe(`
    CREATE INDEX IF NOT EXISTS "ReportingAccessRoleBackup_profileId_idx"
      ON "ReportingAccessRoleBackup"("profileId");
  `);
}

async function runMigration() {
  await ensureTables();
  const backupCount = await db.reportingAccessRoleBackup.count();
  if (backupCount === 0) {
    const existing = await db.profileRole.findMany({ select: { id: true, profileId: true, role: true } });
    if (existing.length > 0) {
      await db.reportingAccessRoleBackup.createMany({
        data: existing.map((row) => ({
          id: row.id,
          profileId: row.profileId,
          role: row.role,
        })),
        skipDuplicates: true,
      });
    }
  }

  const operational = await db.profileRole.findMany({
    where: { role: { not: "admin" } },
    select: { profileId: true, role: true },
  });
  if (operational.length === 0) return;

  await db.profileReportingRole.createMany({
    data: operational.map((row) => ({
      profileId: row.profileId,
      reportingType: INTERNAL_AUDITS,
      role: row.role,
    })),
    skipDuplicates: true,
  });
}
