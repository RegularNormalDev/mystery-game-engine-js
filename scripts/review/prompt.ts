// The full instructions given to the reviewer: the fixed rules plus what
// belongs to this run.

/**
 * @example
 * buildPrompt("Rules", { fingerprint: "ab12", evidencePath: "results/e.json" }).includes("ab12"); // true
 *
 * @param basePrompt The text of review/reviewer-prompt.md.
 */
export function buildPrompt(
  basePrompt: string,
  {
    fingerprint,
    evidencePath,
  }: { readonly fingerprint: string; readonly evidencePath: string },
): string {
  return [
    basePrompt.trimEnd(),
    "",
    "## This run",
    "",
    `- Code fingerprint: ${fingerprint}`,
    `- Evidence file: ${evidencePath}`,
    "",
  ].join("\n");
}
