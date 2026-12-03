import { z } from "zod";

/** Default and maximum page size for list endpoints (specification: about 24). */
export const DEFAULT_PAGE_SIZE = 24;
export const MAX_PAGE_SIZE = 100;

export const uuidSchema = z.uuid();

/** Lowercase words separated by single hyphens, for example "golden-hour-2026". */
export const slugSchema = z
  .string()
  .min(1)
  .max(120)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "must be lowercase letters and numbers separated by single hyphens",
  );

/** Query string pagination: ?page=2&pageSize=24. Values arrive as strings. */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;