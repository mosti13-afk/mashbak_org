import "server-only";
import type { Repo } from "../repo";
import { asViewer } from "./db";
import { mapProfile } from "./map";

// Profile rows as the viewer: RLS lets a member read only their own row; admins read every row (M3 decision 1).
// Other members are read through the view member_profiles (MINI_COLS, PublicProfile), never through this function.
export const profilesRepo: Pick<Repo, "getProfile"> = {
  async getProfile(id) {
    return asViewer(async (c) => {
      const row = (await c.query("select * from profiles where id = $1", [id])).rows[0];
      return row ? mapProfile(row) : null;
    });
  },
};
