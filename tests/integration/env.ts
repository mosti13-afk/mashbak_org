// Integration tests run against a test database in Docker (npm run db:up, port 5444): mashbak_test by default;
// MASHBAK_TEST_DB picks another one so parallel agents do not reset each other's data (docs/plans/M2.md decision 17:
// mashbak_test_b for workstream B, mashbak_test_a2 for A2). global-setup.ts resets, migrates and seeds it once per run.
// Never point these at a shared database.
const TEST_DB = process.env.MASHBAK_TEST_DB ?? "mashbak_test";
if (!/^mashbak_test(_[a-z0-9]+)?$/.test(TEST_DB)) throw new Error(`MASHBAK_TEST_DB must be mashbak_test or mashbak_test_<name>, got "${TEST_DB}"`);

export const TEST_ENV = {
  APP_ENV: "test",
  SITE_URL: "http://localhost:3000",
  DATABASE_URL: `postgres://mashbak_web:mashbak_web@localhost:5444/${TEST_DB}`,
  DATABASE_URL_SERVICE: `postgres://mashbak_owner:mashbak_owner@localhost:5444/${TEST_DB}`,
  SESSION_SECRET: "integration-session-secret-0123456789abcdef",
};

Object.assign(process.env, TEST_ENV);
// Uploads use the local storage driver per test database, never a bucket (docs/plans/M3.md decision 9).
process.env.UPLOADS_DIR ??= ".uploads/test-" + TEST_DB;
