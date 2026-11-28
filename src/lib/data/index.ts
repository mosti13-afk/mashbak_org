import "server-only";
import { pgRepo } from "./pg";

export const repo = pgRepo;
export type { Repo, MemberCard, ApplicationInput, JobInput, ProfilePatch } from "./repo";
