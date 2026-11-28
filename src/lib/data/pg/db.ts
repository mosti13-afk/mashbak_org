import "server-only";
import { getViewer } from "@/lib/session";
import { withViewer, type Db } from "@/server/db";

export const asAnon = <T>(fn: (c: Db) => Promise<T>) => withViewer(null, fn);
/** The signed-in viewer's id, or null. */
export const sessionViewerId = async () => (await getViewer())?.id ?? null;
export const asViewer = async <T>(fn: (c: Db) => Promise<T>) => withViewer(await sessionViewerId(), fn);
