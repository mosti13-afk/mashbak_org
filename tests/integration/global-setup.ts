import "./env";
import { migrate, reset, seed } from "../../scripts/db";

/** Once per run: an empty test database (mashbak_test or MASHBAK_TEST_DB), every migration, then the content and demo seeds (the CLI functions, no subprocess). */
export default async function setup(): Promise<void> {
  await reset();
  await migrate();
  await seed("content");
  await seed("demo");
}
