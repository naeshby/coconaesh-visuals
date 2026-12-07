import { PrismaClient } from "../generated/prisma/client.js";
import { resolveTestDatabaseUrl } from "./test-database.js";

/**
 * Connects to the TEST database and double-checks it by asking the server
 * which database it is really connected to. Refuses anything not ending in
 * "_test", so a wrong setting can never reach development data.
 */
export async function connectTestDatabase(): Promise<PrismaClient> {
  const prisma = new PrismaClient({
    datasourceUrl: resolveTestDatabaseUrl(process.env),
    log: ["error"],
  });
  try {
    const rows = await prisma.$queryRaw<Array<{ name: string }>>`SELECT current_database() AS name`;
    const name = rows[0]?.name ?? "";
    if (!name.endsWith("_test")) {
      throw new Error(
        `Refusing to run integration tests: connected to "${name}", which does not end in _test.`,
      );
    }
  } catch (error) {
    await prisma.$disconnect();
    throw error;
  }
  return prisma;
}

/** Empties every table (only ever called on the test database). */
export async function resetTestDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "photo_tags", "tags", "gallery_photos", "photo_derivatives", "photos", "galleries", "categories" RESTART IDENTITY CASCADE',
  );
}