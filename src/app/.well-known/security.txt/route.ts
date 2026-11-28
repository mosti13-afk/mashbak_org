import { SITE_URL } from "@/lib/env";
import { securityTxt } from "@/lib/security-txt";

// /.well-known/security.txt (lib/security-txt). Per request, because SITE_URL is a runtime variable. The address ends
// in ".txt", so the proxy leaves it alone (no locale redirect).
export const dynamic = "force-dynamic";

export function GET(): Response {
  return new Response(securityTxt(new Date(), SITE_URL), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=86400" } });
}
