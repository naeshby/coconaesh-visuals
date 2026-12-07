import { execFileSync } from "node:child_process";
import { databaseNameOf, resolveTestDatabaseUrl } from "../test/test-database.js";

/**
 * Applies the existing migrations to the TEST database (coconaesh_test).
 * Create the database once first:
 *   docker compose exec -T postgres createdb -U coconaesh coconaesh_test
 *
 * This only runs `prisma migrate deploy` (apply pending migrations). It never
 * resets anything, and it refuses any database whose name does not end in _test.
 *
 * It runs the same `prisma` command the other db:* scripts use, which pnpm
 * puts on the PATH for package scripts.
 */
const testUrl = resolveTestDatabaseUrl(process.env);
console.log(`Applying migrations to the test database "${databaseNameOf(testUrl)}"...`);

try {
  execFileSync("prisma", ["migrate", "deploy", "--schema", "../../prisma/schema.prisma"], {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: testUrl },
  });
} catch (error) {
  const details = error as NodeJS.ErrnoException & { status?: number | null };
  console.error("Could not apply the migrations to the test database.");
  console.error(
    `Reason: ${details.code ?? "command failed"}${details.status != null ? ` (exit code ${details.status})` : ""}: ${details.message}`,
  );
  console.error("Make sure PostgreSQL is running (pnpm dev:db) and that the coconaesh_test database exists.");
  process.exit(1);
}