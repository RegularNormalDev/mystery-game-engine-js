// A short hash of the files a review looked at, so a later step can tell that
// the code changed after the review.
import { createHash } from "node:crypto";

const FINGERPRINT_LENGTH = 12;

/**
 * @example
 * treeFingerprint(["a.ts"], () => "one", ""); // "3f2c9a1b7d40"
 *
 * @param paths Every file of the working tree.
 * @param readContent Null for a
 *   file that cannot be read, such as a deleted one or a folder: it is skipped.
 * @param extra Anything else the review depends on, such as the
 *   prototype's commit.
 * @returns The same for the same files, paths and extra text.
 */
export function treeFingerprint(
  paths: readonly string[],
  readContent: (path: string) => string | Buffer | null,
  extra: string,
): string {
  const hash = createHash("sha256").update(extra).update("\0");
  for (const path of [...paths].sort()) {
    const content = readContent(path);
    if (content !== null) {
      hash.update(path).update("\0").update(content).update("\0");
    }
  }
  return hash.digest("hex").slice(0, FINGERPRINT_LENGTH);
}
