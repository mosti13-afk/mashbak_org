import { z } from "zod";
import { normalizePhone } from "./application";

const optional = (max: number) => z.string().trim().max(max).optional().transform((v) => v || null);

/**
 * HTML `pattern` of the optional phone field: exactly what the schema below accepts, 7 to 15 digits with anything
 * between them (normalizePhone drops every other character). Valid with the `v` flag browsers use.
 */
export const PHONE_PATTERN = "(?:[^0-9]*[0-9]){7,15}[^0-9]*";

export const ContactSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().max(254).transform((s) => s.toLowerCase()),
  phone: z.string().optional().transform((v) => (v ? normalizePhone(v) : null)).pipe(z.string().regex(/^\+?\d{7,15}$/).nullable()),
  subject: optional(160),
  message: z.string().trim().min(2).max(4000),
});
