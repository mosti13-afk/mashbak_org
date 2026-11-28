import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Deploy from GitHub (28.11.2026, Mustafa: one home for the live code, deployed after tests, no stored keys).
const deploy = readFileSync(".github/workflows/deploy.yml", "utf8");
const ci = readFileSync(".github/workflows/ci.yml", "utf8");
const setup = readFileSync("deploy/setup-github-deploy.sh", "utf8");

describe("deploy workflow", () => {
  it("deploys only main, after CI, in the production environment", () => {
    expect(deploy).toMatch(/push:\s*\n\s*branches: \[main\]/);
    expect(deploy).toMatch(/needs: ci/);
    expect(deploy).toMatch(/uses: \.\/\.github\/workflows\/ci\.yml/);
    expect(deploy).toMatch(/environment: production/);
    expect(deploy).toMatch(/if: github\.ref == 'refs\/heads\/main' && vars\.GCP_WIF_PROVIDER != ''/);
  });

  it("signs in keyless and stores no keys", () => {
    expect(deploy).toMatch(/google-github-actions\/auth@v2/);
    expect(deploy).toMatch(/workload_identity_provider: \$\{\{ vars\.GCP_WIF_PROVIDER \}\}/);
    expect(deploy).not.toMatch(/secrets\./);
    expect(deploy).not.toMatch(/credentials_json/);
    // the OIDC token is granted to the deploy job only
    expect(deploy.split("deploy:\n")[0]).not.toMatch(/id-token: write/);
  });

  it("deploys with deploy.sh production in Mashbak's own project and keeps the live operator settings", () => {
    expect(deploy).toMatch(/PROJECT: mashbak-514315/);
    expect(deploy).not.toMatch(/project-d78ee403/);
    expect(deploy).toMatch(/node scripts\/live-env\.mjs/);
    expect(deploy).toMatch(/bash deploy\/deploy\.sh production/);
    expect(deploy).toMatch(/cancel-in-progress: false/);
  });

  it("CI runs typecheck, lint, unit, build and integration and is callable from deploy", () => {
    for (const step of ["npm run typecheck", "npm run lint", "npm test", "npm run build", "--project integration", "workflow_call"]) {
      expect(ci).toContain(step);
    }
  });
});

describe("the auth action's credentials file", () => {
  it("is never committed, uploaded to Cloud Build or copied into the image", () => {
    for (const f of [".gitignore", ".dockerignore", ".gcloudignore"]) expect(readFileSync(f, "utf8"), f).toMatch(/^gha-creds-\*\.json$/m);
  });
});

describe("setup-github-deploy.sh", () => {
  it("trusts only this repository's main branch, the deploy workflow and the production environment", () => {
    expect(setup).toMatch(/REPO="mosti13-afk\/mashbak_org"/);
    expect(setup).toContain("assertion.repository_id == '$REPO_ID'");
    expect(setup).toContain("assertion.ref == 'refs/heads/main'");
    expect(setup).toContain("assertion.job_workflow_ref == '$REPO/.github/workflows/deploy.yml@refs/heads/main'");
    expect(setup).toContain("assertion.environment == 'production'");
  });

  it("acts only in mashbak-514315 and never creates keys or broad roles", () => {
    expect(setup).toMatch(/PROJECT="mashbak-514315"/);
    expect(setup).not.toMatch(/project-d78ee403|matchbak/);
    expect(setup).not.toMatch(/keys create/);
    expect(setup).not.toMatch(/roles\/(owner|editor)\b/);
  });
});
