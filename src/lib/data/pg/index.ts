import "server-only";
import type { Repo } from "../repo";
import { accountRepo } from "./account";
import { adminRepo } from "./admin";
import { analyticsRepo } from "./analytics";
import { asksRepo } from "./asks";
import { assistantRepo } from "./assistant";
import { auditRepo } from "./audit";
import { broadcastsRepo } from "./broadcasts";
import { careersRepo } from "./careers";
import { companiesRepo } from "./companies";
import { connectionsRepo } from "./connections";
import { contentRepo } from "./content";
import { NotPortedError, type Milestone } from "./errors";
import { eventsRepo } from "./events";
import { jobsRepo } from "./jobs";
import { membersRepo } from "./members";
import { notificationsRepo } from "./notifications";
import { notifyStoreRepo } from "./notify-store";
import { preapprovedRepo } from "./preapproved";
import { profilesRepo } from "./profiles";
import { referralsRepo } from "./referrals";

// The repo on pg: the M1 slice, the M2 public site and admin core, the M3 member core (docs/plans/M3.md task B2) and
// M4 asks and offers, careers sync, broadcasts and the digest log (docs/plans/M4.md task B2). A method added to Repo
// before it is ported goes into `pending` with its milestone and rejects with NotPortedError; the Record type keeps
// that list exhaustive against the Repo interface. Nothing is pending after M4; the M5 methods live in ./assistant
// (Phase A stubs that throw "M5 pending", docs/plans/M5.md section 2).
const implemented = {
  ...contentRepo, ...eventsRepo, ...profilesRepo, ...notificationsRepo, ...adminRepo, ...auditRepo, ...analyticsRepo, ...notifyStoreRepo,
  ...membersRepo, ...connectionsRepo, ...jobsRepo, ...referralsRepo, ...companiesRepo, ...accountRepo,
  ...asksRepo, ...careersRepo, ...broadcastsRepo, ...assistantRepo, ...preapprovedRepo,
};
type Pending = Exclude<keyof Repo, keyof typeof implemented>;

const pending: Record<Pending, Milestone> = {};

const stubs = Object.fromEntries(
  (Object.entries(pending) as [string, Milestone][]).map(([method, milestone]) => [
    method,
    async () => {
      throw new NotPortedError(method, milestone);
    },
  ]),
) as unknown as Pick<Repo, Pending>;

export const pgRepo: Repo = { ...stubs, ...implemented };
