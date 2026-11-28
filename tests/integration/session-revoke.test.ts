import { afterAll, describe, expect, it } from "vitest";
import { revokeSession } from "@/server/auth/session";
import { closePools } from "@/server/db";
import { makeMember, service } from "./helpers";

// Sign-out revokes the token server side (docs/specs/03-auth.md sessions): a copied cookie must stop working.
afterAll(closePools);

const version = async (id: string) =>
  (await service<{ session_version: number }>("select session_version from users where id = $1", [id])).rows[0]?.session_version;

describe("revokeSession", () => {
  it("bumps session_version, so tokens signed with the old version no longer match", async () => {
    const id = await makeMember();
    const sv = await version(id);
    await revokeSession(id, sv!);
    expect(await version(id)).toBe(sv! + 1);
  });

  it("ignores a stale version, so an old token cannot sign out a newer session", async () => {
    const id = await makeMember();
    const sv = await version(id);
    await revokeSession(id, sv! - 1);
    expect(await version(id)).toBe(sv);
  });
});
