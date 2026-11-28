
import { prisma } from "../lib/prisma.js";

async function main() {
  console.log("Connecting to PostgreSQL through Prisma...");

  await prisma.$queryRaw`SELECT 1`;
  console.log("  ✓ connection   PostgreSQL responded successfully");

  console.log("Database connectivity verified.");
}

main()
  .catch((error) => {
    console.error("Database check FAILED:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
