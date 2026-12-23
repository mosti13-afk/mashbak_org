import type { Locale } from "./config";
import data from "./messages/event-tables.json";

/* Table numbers at an event (PLAN D127): the Admin tab, and what the ticket and the door show. */
export type TablesDict = typeof data.ar;
export const tablesDict: Record<Locale, TablesDict> = data;
