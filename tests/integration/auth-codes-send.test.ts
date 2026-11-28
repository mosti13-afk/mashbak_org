import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { requestLoginCode } from "@/server/auth/codes";
import { closePools } from "@/server/db";
import { makeMember } from "./helpers";

// CL-6: when the email provider rejects the code email, the member is told ("send") instead of waiting for it.
vi.mock("@/server/notify/email", () => ({ sendEmail: vi.fn(async () => "failed") }));
afterAll(closePools);

describe("requestLoginCode with a failed send (CL-6)", () => {
  it("returns send, not sent", async () => {
    const email = `send-${randomUUID().slice(0, 8)}@mashbak.test`;
    await makeMember({ email });
    expect(await requestLoginCode(email, `test-${randomUUID()}`, "en")).toBe("send");
  });
});
