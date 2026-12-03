import { z } from "zod";
import { REPO_ROOT } from "./paths.js";
import { resolveStorageRoot } from "./storage-root.js";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_HOST: z.string().min(1).default("0.0.0.0"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  WEB_ORIGIN: z.string().url(),
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, "must be a PostgreSQL connection string"),
  // Where photographs are kept. "local" is the only driver for now; an
  // S3-compatible one (for example Cloudflare R2) is added later.
  STORAGE_DRIVER: z.enum(["local"]).default("local"),
  // Relative values are resolved against the repository root, so "./storage"
  // means the same folder no matter where the API is started from.
  STORAGE_ROOT: z
    .string()
    .trim()
    .min(1)
    .default("./storage")
    .transform((value) => resolveStorageRoot(value, REPO_ROOT)),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    console.error("Invalid environment configuration:");
    for (const issue of parsed.error.issues) {
      console.error(`  - ${issue.path.join(".") || "(root)"}: ${issue.message}`);
    }
    console.error("Check your .env file against .env.example.");
    process.exit(1);
  }

  return parsed.data;
}

export const env: Env = loadEnv();