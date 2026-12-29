// The files git would commit, and a fingerprint of them, so a review can be
// tied to the exact code it looked at.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { treeFingerprint } from "./fingerprint.ts";

/** @returns The output of git, run in `root`. */
function git(root: string, args: readonly string[]): string {
  // eslint-disable-next-line sonarjs/no-os-command-from-path -- a developer tool run from the repository, using the developer's own git
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

/**
 * @example
 * workingTreeFiles("/repo"); // ["package.json", "engine/src/index.ts", …]
 *
 * @param root The repository root.
 * @returns Tracked files, and new files that are not ignored.
 */
export function workingTreeFiles(root: string): readonly string[] {
  return git(root, ["ls-files", "--cached", "--others", "--exclude-standard"])
    .split("\n")
    .filter(Boolean);
}

/**
 * @returns The commit of the prototype submodule, or "" when the
 *   repository has none.
 */
function prototypeCommit(root: string): string {
  try {
    return git(root, ["rev-parse", "HEAD:prototype"]);
  } catch {
    return "";
  }
}

/**
 * @example
 * currentFingerprint("/repo"); // "bb4f4532b94b"
 *
 * @param root The repository root.
 * @returns The same for the same files and prototype commit.
 */
export function currentFingerprint(root: string): string {
  const readOrNull = (path: string) => {
    try {
      return readFileSync(join(root, path));
    } catch {
      return null;
    }
  };
  return treeFingerprint(
    workingTreeFiles(root),
    readOrNull,
    prototypeCommit(root),
  );
}
