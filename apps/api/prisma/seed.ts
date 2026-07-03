import { PrismaClient } from "@prisma/client";
import { DEFAULT_ROLE_PERMISSIONS, PLAN_DEFAULT_LIMITS, PlanCode, RoleName } from "@erp-hotels/shared";
import { PasswordService } from "../src/security/password.service";

const prisma = new PrismaClient();
const passwordService = new PasswordService();

const PLATFORM_ORG_NAME = "ERP Hotels Cameroun - Plateforme";

async function seedPlans(): Promise<void> {
  for (const code of Object.values(PlanCode)) {
    const limits = PLAN_DEFAULT_LIMITS[code];
    await prisma.plan.upsert({
      where: { code },
      update: {
        maxSites: limits.maxSites,
        maxRooms: limits.maxRooms,
        maxUsers: limits.maxUsers,
        maxDevicesPerSite: limits.maxDevicesPerSite,
        modules: limits.modules,
      },
      create: {
        code,
        name: code.charAt(0) + code.slice(1).toLowerCase(),
        maxSites: limits.maxSites,
        maxRooms: limits.maxRooms,
        maxUsers: limits.maxUsers,
        maxDevicesPerSite: limits.maxDevicesPerSite,
        modules: limits.modules,
      },
    });
  }
  // eslint-disable-next-line no-console
  console.log("Plans initialises:", Object.values(PlanCode).join(", "));
}

/**
 * Cree le premier compte SUPER_ADMIN de la plateforme, seul moyen d'obtenir
 * un utilisateur avec la permission license:manage necessaire pour onboarder
 * les premiers clients. A executer une seule fois par environnement.
 */
async function seedPlatformSuperAdmin(): Promise<void> {
  const email = process.env.PLATFORM_ADMIN_EMAIL;
  const password = process.env.PLATFORM_ADMIN_PASSWORD;

  if (!email || !password) {
    // eslint-disable-next-line no-console
    console.log(
      "PLATFORM_ADMIN_EMAIL / PLATFORM_ADMIN_PASSWORD non definis : super-admin non cree.",
    );
    return;
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    // eslint-disable-next-line no-console
    console.log("Super-admin plateforme deja existant, seed ignore.");
    return;
  }

  const organization = await prisma.organization.upsert({
    where: { id: "00000000-0000-0000-0000-000000000000" },
    update: {},
    create: { id: "00000000-0000-0000-0000-000000000000", name: PLATFORM_ORG_NAME },
  });

  const role = await prisma.role.upsert({
    where: { organizationId_name: { organizationId: organization.id, name: RoleName.SUPER_ADMIN } },
    update: {},
    create: {
      organizationId: organization.id,
      name: RoleName.SUPER_ADMIN,
      permissions: DEFAULT_ROLE_PERMISSIONS.SUPER_ADMIN,
      isSystem: true,
    },
  });

  const passwordHash = await passwordService.hash(password);

  await prisma.user.create({
    data: {
      organizationId: organization.id,
      roleId: role.id,
      email,
      passwordHash,
      firstName: "Super",
      lastName: "Admin",
    },
  });

  // eslint-disable-next-line no-console
  console.log(`Super-admin plateforme cree : ${email}`);
}

async function main(): Promise<void> {
  await seedPlans();
  await seedPlatformSuperAdmin();
}

main()
  .catch((error) => {
    // eslint-disable-next-line no-console
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
