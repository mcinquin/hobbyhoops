import { z } from "zod";
import { SHARE_LINK_EXPIRY_DAYS, SHARE_LINK_TITLE_MAX } from "./share-links";

/** `POST /api/share-links`: title, collection filters (URL query string) and lifetime. */
export const shareLinkCreateSchema = z
  .object({
    title: z.string().trim().max(SHARE_LINK_TITLE_MAX).optional().default(""),
    filters: z.string().trim().max(2_000).optional().default(""),
    expiresInDays: z
      .number()
      .int()
      .refine((days) => (SHARE_LINK_EXPIRY_DAYS as readonly number[]).includes(days)),
  })
  .strict();

export const shareLinkIdSchema = z.string().trim().regex(/^[A-Za-z0-9_-]{12}$/);
