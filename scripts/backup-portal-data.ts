import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(process.cwd(), "backups");
  await mkdir(dir, { recursive: true });
  const payload = {
    createdAt: new Date().toISOString(),
    profiles: await db.profile.findMany(),
    profileRoles: await db.profileRole.findMany(),
    reportingRoles: await db.profileReportingRole.findMany().catch(() => []),
    roleBackup: await db.reportingAccessRoleBackup.findMany().catch(() => []),
    counts: {
      sessions: await db.session.count(),
      departments: await db.department.count(),
      departmentMembers: await db.departmentMember.count(),
      auditFolders: await db.auditFolder.count(),
      recommendations: await db.recommendation.count(),
      supplements: await db.recommendationFieldSupplement.count(),
      auditLogs: await db.auditLog.count(),
      tempPasswords: await db.tempPassword.count(),
    },
  };
  const file = path.join(dir, `portal-backup-${stamp}.json`);
  await writeFile(file, JSON.stringify(payload));
  console.log(file);
}

main()
  .finally(async () => {
    await db.$disconnect();
  });
