import "server-only";
import { withService } from "@/server/db";

/** Where a freshly signed-in user lands: admins on /admin, everyone else on /app (reference). */
export async function homeFor(userId: string): Promise<"admin" | "app"> {
  const role = await withService(async (c) => (await c.query<{ role: string }>("select role from profiles where id = $1", [userId])).rows[0]?.role);
  return role === "admin" ? "admin" : "app";
}
