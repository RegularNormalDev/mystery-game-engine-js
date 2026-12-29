// Lists and reads the files a check scans.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { SourceFile } from "./banned-words.ts";

/**
 * @example
 * readSources("/repo", ["engine/src"], [".ts"]); // [{ path: "engine/src/index.ts", text: "…" }]
 *
 * @param root The repository root.
 * @param folders Folders under the root, scanned recursively;
 *   node_modules is skipped.
 * @param extensions File extensions to keep, such as ".ts".
 * @returns Paths relative to the root,
 *   sorted, so the output does not depend on the file system's order.
 */
export function readSources(
  root: string,
  folders: readonly string[],
  extensions: readonly string[],
): readonly SourceFile[] {
  return folders
    .flatMap((folder) =>
      readdirSync(join(root, folder), { recursive: true, encoding: "utf8" })
        .map((name) => join(folder, name))
        .filter((path) => !path.split("/").includes("node_modules"))
        .filter((path) =>
          extensions.some((extension) => path.endsWith(extension)),
        ),
    )
    .sort()
    .map((path) => ({ path, text: readFileSync(join(root, path), "utf8") }));
}
