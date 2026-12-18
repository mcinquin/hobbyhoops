import { describe, expect, it, vi } from "vitest";
import rules from "./release-dependency-rules.cjs";

const {
  isDependencyCommit,
  isReleasingDevDependencyCommit,
  parseUpdatedDependencyNames,
  devDependencyReleaseAnalyzer,
} = rules;

describe("isDependencyCommit", () => {
  it.each([
    [{ type: "build", scope: "deps" }, true],
    [{ type: "chore", scope: "deps-dev" }, true],
    [{ type: "ci", scope: "deps" }, true],
    [{ type: "ci", scope: undefined }, false],
    [{ type: "feat", scope: "deps" }, false],
  ])("%o → %s", (commit, expected) => {
    expect(isDependencyCommit(commit)).toBe(expected);
  });
});

/** Message de commit Dependabot avec pied `updated-dependencies`. */
function dependabot(header: string, names: string[]) {
  const footer = names
    .map(
      (name) =>
        `- dependency-name: ${name}\n  dependency-version: 1.0.0\n  dependency-type: direct:development\n  update-type: version-update:semver-patch`
    )
    .join("\n");
  return `${header}\n\nBumps stuff.\n\n---\nupdated-dependencies:\n${footer}\n...\n\nSigned-off-by: dependabot[bot] <support@github.com>`;
}

const DEV_GROUP = "build(deps-dev): bump the dev-tools group with 2 updates";

describe("parseUpdatedDependencyNames", () => {
  it("extracts and unquotes names from the Dependabot footer", () => {
    const message = dependabot(DEV_GROUP, ["vitest", '"@tailwindcss/postcss"']);
    expect(parseUpdatedDependencyNames(message)).toEqual(["vitest", "@tailwindcss/postcss"]);
  });

  it("returns an empty list without footer", () => {
    expect(parseUpdatedDependencyNames("chore(deps-dev): bump husky")).toEqual([]);
  });
});

describe("isReleasingDevDependencyCommit", () => {
  it.each([
    ["dev tooling group", dependabot(DEV_GROUP, ["vitest", "eslint"]), false],
    ["typescript", dependabot("build(deps-dev): bump typescript", ["typescript"]), false],
    ["tailwindcss", dependabot("build(deps-dev): bump tailwindcss", ["tailwindcss"]), true],
    ["tailwind in dev group", dependabot(DEV_GROUP, ["vitest", '"@tailwindcss/postcss"']), true],
    ["prod scope (handled by commit-analyzer)", dependabot("build(deps): bump tailwind-merge", ["tailwind-merge"]), false],
    ["manual tailwind commit", "chore(deps-dev): bump tailwindcss to 4.3", true],
    ["manual dev commit", "chore(deps-dev): bump husky", false],
    ["GitHub Action", "ci(deps): bump actions/checkout from 5 to 6", false],
    ["feature commit", "feat(ui): tailwindcss tweaks", false],
  ])("%s", (_label, message, expected) => {
    expect(isReleasingDevDependencyCommit(message)).toBe(expected);
  });
});

describe("devDependencyReleaseAnalyzer", () => {
  const logger = { log: vi.fn() };

  it("returns patch when a commit bumps Tailwind", () => {
    const commits = [
      { hash: "a", message: dependabot(DEV_GROUP, ["eslint"]) },
      { hash: "b", message: dependabot(DEV_GROUP, ["tailwindcss"]) },
    ];
    expect(devDependencyReleaseAnalyzer.analyzeCommits({}, { commits, logger })).toBe("patch");
  });

  it("returns null when only dev tooling changed", () => {
    const commits = [{ hash: "a", message: dependabot(DEV_GROUP, ["eslint"]) }];
    expect(devDependencyReleaseAnalyzer.analyzeCommits({}, { commits, logger })).toBeNull();
  });
});
