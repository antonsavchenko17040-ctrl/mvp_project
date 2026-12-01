import { db } from "@/lib/db";

let pending: Promise<void> | null = null;

/**
 * Адитивні таблиці модуля. Повторний виклик нічого не змінює і не чіпає дані аудитів.
 * Потрібен, якщо застосунок стартує до того, як схема з’явиться через prisma db push.
 */
export function ensurePerformanceSchema(): Promise<void> {
  if (!pending) {
    pending = applyPerformanceSchema().catch((error) => {
      pending = null;
      throw error;
    });
  }
  return pending;
}

async function applyPerformanceSchema(): Promise<void> {
  await db.$executeRawUnsafe(`
    DO $$ BEGIN
      CREATE TYPE "PerformanceMeasureStatus" AS ENUM (
        'draft',
        'in_progress',
        'manager_review',
        'analyst_review',
        'revision',
        'published'
      );
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END $$;
  `);

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "PerformanceYearFolder" (
      "id" TEXT NOT NULL,
      "year" INTEGER NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "archivedAt" TIMESTAMP(3),
      "createdById" TEXT,
      CONSTRAINT "PerformanceYearFolder_pkey" PRIMARY KEY ("id")
    );
  `);
  await db.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "PerformanceYearFolder_year_key" ON "PerformanceYearFolder"("year");`,
  );
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "PerformanceYearFolder_createdAt_idx" ON "PerformanceYearFolder"("createdAt");`,
  );

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "PerformanceMeasureGroup" (
      "id" TEXT NOT NULL,
      "folderId" TEXT NOT NULL,
      "title" TEXT NOT NULL,
      "position" INTEGER NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "PerformanceMeasureGroup_pkey" PRIMARY KEY ("id")
    );
  `);
  await db.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "PerformanceMeasureGroup_folderId_position_key" ON "PerformanceMeasureGroup"("folderId", "position");`,
  );
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "PerformanceMeasureGroup_folderId_idx" ON "PerformanceMeasureGroup"("folderId");`,
  );

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "PerformanceMeasure" (
      "id" TEXT NOT NULL,
      "groupId" TEXT NOT NULL,
      "position" INTEGER NOT NULL,
      "activityText" TEXT NOT NULL DEFAULT '',
      "criteriaText" TEXT NOT NULL DEFAULT '',
      "status" "PerformanceMeasureStatus" NOT NULL DEFAULT 'draft',
      "executionState" TEXT NOT NULL DEFAULT '',
      "conclusion" TEXT NOT NULL DEFAULT '',
      "submittedAt" TIMESTAMP(3),
      "managerComment" TEXT NOT NULL DEFAULT '',
      "analystComment" TEXT NOT NULL DEFAULT '',
      "verifiedAt" TIMESTAMP(3),
      "verifiedById" TEXT,
      "publishedExecutionState" TEXT NOT NULL DEFAULT '',
      "publishedConclusion" TEXT NOT NULL DEFAULT '',
      "publishedAt" TIMESTAMP(3),
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "PerformanceMeasure_pkey" PRIMARY KEY ("id")
    );
  `);
  await db.$executeRawUnsafe(
    `CREATE UNIQUE INDEX IF NOT EXISTS "PerformanceMeasure_groupId_position_key" ON "PerformanceMeasure"("groupId", "position");`,
  );
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "PerformanceMeasure_groupId_idx" ON "PerformanceMeasure"("groupId");`,
  );
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "PerformanceMeasure_status_idx" ON "PerformanceMeasure"("status");`,
  );

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "PerformanceMeasureDepartment" (
      "measureId" TEXT NOT NULL,
      "departmentId" TEXT NOT NULL,
      CONSTRAINT "PerformanceMeasureDepartment_pkey" PRIMARY KEY ("measureId", "departmentId")
    );
  `);
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "PerformanceMeasureDepartment_departmentId_idx" ON "PerformanceMeasureDepartment"("departmentId");`,
  );

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "PerformanceFieldRevision" (
      "id" TEXT NOT NULL,
      "measureId" TEXT NOT NULL,
      "fieldKey" TEXT NOT NULL,
      "content" TEXT NOT NULL,
      "changeReason" TEXT NOT NULL DEFAULT '',
      "createdById" TEXT,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT "PerformanceFieldRevision_pkey" PRIMARY KEY ("id")
    );
  `);
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "PerformanceFieldRevision_measureId_createdAt_idx" ON "PerformanceFieldRevision"("measureId", "createdAt");`,
  );

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "PerformanceResultEdition" (
      "id" TEXT NOT NULL,
      "measureId" TEXT NOT NULL,
      "executionState" TEXT NOT NULL,
      "conclusion" TEXT NOT NULL,
      "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "verifiedById" TEXT,
      CONSTRAINT "PerformanceResultEdition_pkey" PRIMARY KEY ("id")
    );
  `);
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "PerformanceResultEdition_measureId_verifiedAt_idx" ON "PerformanceResultEdition"("measureId", "verifiedAt");`,
  );

  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "PerformanceNotice" (
      "id" TEXT NOT NULL,
      "profileId" TEXT NOT NULL,
      "measureId" TEXT NOT NULL,
      "message" TEXT NOT NULL,
      "href" TEXT NOT NULL,
      "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
      "readAt" TIMESTAMP(3),
      CONSTRAINT "PerformanceNotice_pkey" PRIMARY KEY ("id")
    );
  `);
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "PerformanceNotice_profileId_readAt_idx" ON "PerformanceNotice"("profileId", "readAt");`,
  );
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "PerformanceNotice_measureId_idx" ON "PerformanceNotice"("measureId");`,
  );

  await db.$executeRawUnsafe(`
    DO $$ BEGIN
      ALTER TABLE "PerformanceYearFolder"
        ADD CONSTRAINT "PerformanceYearFolder_createdById_fkey"
        FOREIGN KEY ("createdById") REFERENCES "Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);
  await db.$executeRawUnsafe(`
    DO $$ BEGIN
      ALTER TABLE "PerformanceMeasureGroup"
        ADD CONSTRAINT "PerformanceMeasureGroup_folderId_fkey"
        FOREIGN KEY ("folderId") REFERENCES "PerformanceYearFolder"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);
  await db.$executeRawUnsafe(`
    DO $$ BEGIN
      ALTER TABLE "PerformanceMeasure"
        ADD CONSTRAINT "PerformanceMeasure_groupId_fkey"
        FOREIGN KEY ("groupId") REFERENCES "PerformanceMeasureGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);
  await db.$executeRawUnsafe(`
    DO $$ BEGIN
      ALTER TABLE "PerformanceMeasure"
        ADD CONSTRAINT "PerformanceMeasure_verifiedById_fkey"
        FOREIGN KEY ("verifiedById") REFERENCES "Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);
  await db.$executeRawUnsafe(`
    DO $$ BEGIN
      ALTER TABLE "PerformanceMeasureDepartment"
        ADD CONSTRAINT "PerformanceMeasureDepartment_measureId_fkey"
        FOREIGN KEY ("measureId") REFERENCES "PerformanceMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);
  await db.$executeRawUnsafe(`
    DO $$ BEGIN
      ALTER TABLE "PerformanceMeasureDepartment"
        ADD CONSTRAINT "PerformanceMeasureDepartment_departmentId_fkey"
        FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);
  await db.$executeRawUnsafe(`
    DO $$ BEGIN
      ALTER TABLE "PerformanceFieldRevision"
        ADD CONSTRAINT "PerformanceFieldRevision_measureId_fkey"
        FOREIGN KEY ("measureId") REFERENCES "PerformanceMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);
  await db.$executeRawUnsafe(`
    DO $$ BEGIN
      ALTER TABLE "PerformanceFieldRevision"
        ADD CONSTRAINT "PerformanceFieldRevision_createdById_fkey"
        FOREIGN KEY ("createdById") REFERENCES "Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);
  await db.$executeRawUnsafe(`
    DO $$ BEGIN
      ALTER TABLE "PerformanceResultEdition"
        ADD CONSTRAINT "PerformanceResultEdition_measureId_fkey"
        FOREIGN KEY ("measureId") REFERENCES "PerformanceMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);
  await db.$executeRawUnsafe(`
    DO $$ BEGIN
      ALTER TABLE "PerformanceResultEdition"
        ADD CONSTRAINT "PerformanceResultEdition_verifiedById_fkey"
        FOREIGN KEY ("verifiedById") REFERENCES "Profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);
  await db.$executeRawUnsafe(`
    DO $$ BEGIN
      ALTER TABLE "PerformanceNotice"
        ADD CONSTRAINT "PerformanceNotice_profileId_fkey"
        FOREIGN KEY ("profileId") REFERENCES "Profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);
  await db.$executeRawUnsafe(`
    DO $$ BEGIN
      ALTER TABLE "PerformanceNotice"
        ADD CONSTRAINT "PerformanceNotice_measureId_fkey"
        FOREIGN KEY ("measureId") REFERENCES "PerformanceMeasure"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    EXCEPTION WHEN duplicate_object THEN NULL;
    END $$;
  `);

  await db.$executeRawUnsafe(
    `ALTER TABLE "AuditLog" ADD COLUMN IF NOT EXISTS "reportingType" TEXT NOT NULL DEFAULT '';`,
  );
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "AuditLog_reportingType_idx" ON "AuditLog"("reportingType");`,
  );
}
