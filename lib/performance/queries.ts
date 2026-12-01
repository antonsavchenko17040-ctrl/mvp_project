import type { PerformanceMeasureStatus, Prisma } from "@prisma/client";

import { db } from "@/lib/db";
import { sharesPerformanceDepartment, type PerformanceAccess } from "@/lib/performance/access";
import { ensurePerformanceSchema } from "@/lib/performance/migrate";
import type { OperationalRole } from "@/lib/reporting/catalog";

const listInclude = {
  group: { include: { folder: true } },
  departments: { include: { department: { select: { id: true, name: true } } } },
} satisfies Prisma.PerformanceMeasureInclude;

export type PerformanceMeasureListItem = Prisma.PerformanceMeasureGetPayload<{ include: typeof listInclude }>;

function roleWhere(access: PerformanceAccess, role: OperationalRole | "admin"): Prisma.PerformanceMeasureWhereInput {
  if (access.isAdmin || role === "admin" || role === "editor") return {};
  if (role === "analyst") {
    return { status: { in: ["analyst_review", "published"] } };
  }
  if (access.departmentIds.length === 0) return { id: "__none__" };
  return {
    status: { not: "draft" },
    departments: { some: { departmentId: { in: access.departmentIds } } },
  };
}

export async function listPerformanceFolders() {
  await ensurePerformanceSchema();
  return db.performanceYearFolder.findMany({
    orderBy: { year: "desc" },
    include: {
      groups: { include: { measures: { select: { status: true } } } },
    },
  });
}

export async function getPerformanceFolder(year: number) {
  await ensurePerformanceSchema();
  return db.performanceYearFolder.findUnique({
    where: { year },
    include: {
      groups: {
        orderBy: { position: "asc" },
        include: {
          measures: {
            orderBy: { position: "asc" },
            include: {
              departments: { include: { department: { select: { id: true, name: true } } } },
            },
          },
        },
      },
    },
  });
}

export async function listVisiblePerformanceMeasures(input: {
  access: PerformanceAccess;
  role: OperationalRole | "admin";
  query?: string;
  status?: string;
}) {
  await ensurePerformanceSchema();
  const q = (input.query ?? "").trim();
  const number = q.match(/^(\d+)\.(\d+)$/);
  const where: Prisma.PerformanceMeasureWhereInput = {
    AND: [
      roleWhere(input.access, input.role),
      input.status ? { status: input.status as PerformanceMeasureStatus } : {},
      q
        ? number
          ? { position: Number(number[2]), group: { position: Number(number[1]) } }
          : {
              OR: [
                { activityText: { contains: q, mode: "insensitive" } },
                { criteriaText: { contains: q, mode: "insensitive" } },
                { group: { title: { contains: q, mode: "insensitive" } } },
                { departments: { some: { department: { name: { contains: q, mode: "insensitive" } } } } },
              ],
            }
        : {},
    ],
  };
  return db.performanceMeasure.findMany({
    where,
    include: listInclude,
    orderBy: [{ group: { folder: { year: "desc" } } }, { group: { position: "asc" } }, { position: "asc" }],
  });
}

export async function getPerformanceMeasureDetail(id: string) {
  await ensurePerformanceSchema();
  return db.performanceMeasure.findUnique({
    where: { id },
    include: {
      ...listInclude,
      revisions: { orderBy: { createdAt: "asc" }, include: { createdBy: { select: { fullName: true, email: true } } } },
      editions: { orderBy: { verifiedAt: "desc" }, include: { verifiedBy: { select: { fullName: true, email: true } } } },
    },
  });
}

export function canOpenPerformanceMeasure(
  access: PerformanceAccess,
  role: OperationalRole | "admin",
  measure: { status: PerformanceMeasureStatus; departments: { departmentId: string }[] },
): boolean {
  if (access.isAdmin || role === "admin") return role === "admin" ? access.isAdmin : true;
  if (role === "editor") return access.roles.has("editor");
  if (role === "analyst") {
    if (!(access.isAdmin || access.roles.has("analyst"))) return false;
    return measure.status === "analyst_review" || measure.status === "published";
  }
  if (!(access.isAdmin || access.roles.has(role))) return false;
  if (measure.status === "draft") return false;
  return sharesPerformanceDepartment(access, measure.departments.map((item) => item.departmentId));
}

export type PublicPerformanceFolder = {
  id: string;
  year: number;
  archivedAt: Date | null;
  groups: Array<{
    id: string;
    title: string;
    position: number;
    measures: Array<{
      id: string;
      position: number;
      activityText: string;
      criteriaText: string;
      supplements: Array<{ fieldKey: string; content: string }>;
      departments: string[];
      publishedExecutionState: string;
      publishedConclusion: string;
    }>;
  }>;
};

export async function listPublicPerformanceFolders(input: {
  archived: boolean | null;
  year: number | null;
  query: string;
}): Promise<PublicPerformanceFolder[]> {
  await ensurePerformanceSchema();
  const folders = await db.performanceYearFolder.findMany({
    where: {
      ...(input.archived === true ? { archivedAt: { not: null } } : {}),
      ...(input.archived === false ? { archivedAt: null } : {}),
      ...(input.year != null ? { year: input.year } : {}),
      groups: { some: { measures: { some: { status: { not: "draft" } } } } },
    },
    orderBy: { year: "desc" },
    include: {
      groups: {
        orderBy: { position: "asc" },
        include: {
          measures: {
            where: { status: { not: "draft" } },
            orderBy: { position: "asc" },
            include: {
              departments: { include: { department: { select: { name: true } } } },
              revisions: {
                where: { fieldKey: { in: ["activityText", "criteriaText"] } },
                orderBy: { createdAt: "asc" },
                select: { fieldKey: true, content: true },
              },
            },
          },
        },
      },
    },
  });

  const query = input.query.trim().toLowerCase();
  return folders
    .map((folder) => ({
      id: folder.id,
      year: folder.year,
      archivedAt: folder.archivedAt,
      groups: folder.groups
        .map((group) => ({
          id: group.id,
          title: group.title,
          position: group.position,
          measures: group.measures
            .filter((measure) => {
              if (!query) return true;
              const blob = [
                group.title,
                measure.activityText,
                measure.criteriaText,
                ...measure.departments.map((item) => item.department.name),
                `${group.position}.${measure.position}`,
              ]
                .join(" ")
                .toLowerCase();
              return blob.includes(query);
            })
            .map((measure) => ({
              id: measure.id,
              position: measure.position,
              activityText: measure.activityText,
              criteriaText: measure.criteriaText,
              supplements: measure.revisions,
              departments: measure.departments.map((item) => item.department.name),
              publishedExecutionState: measure.publishedExecutionState,
              publishedConclusion: measure.publishedConclusion,
            })),
        }))
        .filter((group) => group.measures.length > 0),
    }))
    .filter((folder) => folder.groups.length > 0);
}

export async function listPerformanceNotices(profileId: string) {
  await ensurePerformanceSchema();
  const rows = await db.performanceNotice.findMany({
    where: { profileId, readAt: null },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  return rows.map((row) => ({
    id: row.id,
    sequenceNumber: 0,
    folderTitle: "",
    daysLeft: 0,
    href: row.href,
    message: row.message,
    variant: "notice" as const,
  }));
}
