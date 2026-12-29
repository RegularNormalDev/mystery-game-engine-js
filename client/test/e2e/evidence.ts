// Shared by the module specs: each case of a module's prototype is typed as a
// command into the browser terminal, and a screenshot of the result is
// attached to the Playwright report.
import { expect, test } from "@playwright/test";

import { openTerminal, typeLine } from "./terminal-page.ts";
import type { Page } from "@playwright/test";

export type Run = {
  /** Typed after the command. */
  readonly args: string;
  /** Lines the terminal must show. */
  readonly expected: readonly (string | RegExp)[];
  /** Text that must not appear. */
  readonly absent?: string;
};

export type EvidenceCase = {
  /** Case ID in the prototype. */
  readonly id: string;
  readonly title: string;
  /** One command each, typed in order. */
  readonly runs: readonly Run[];
};

export function oneRun(
  id: string,
  title: string,
  args: string,
  expected: readonly (string | RegExp)[],
  absent?: string,
): EvidenceCase {
  return {
    id,
    title,
    runs: [{ args, expected, ...(absent !== undefined && { absent }) }],
  };
}

/**
 * Registers one describe per kind, named "<prefix>: <kind>", and one test per
 * case, named "<ID> <title>". The PR report reads these names.
 *
 * @param prefix Module name, such as item-collection.
 * @param command The client command that runs a case.
 */
export function defineEvidence(
  prefix: string,
  command: string,
  casesByKind: Record<string, readonly EvidenceCase[]>,
): void {
  for (const [kind, cases] of Object.entries(casesByKind)) {
    test.describe(`${prefix}: ${kind}`, () => {
      test.beforeEach(async ({ page }) => openTerminal(page));
      for (const evidenceCase of cases) {
        test(`${evidenceCase.id} ${evidenceCase.title}`, async ({
          page,
        }, testInfo) => {
          for (const run of evidenceCase.runs) {
            await typeRun(page, command, run);
          }
          await testInfo.attach(`${evidenceCase.id} evidence`, {
            body: await page.locator("#terminal").screenshot(),
            contentType: "image/png",
          });
        });
      }
    });
  }
}

async function typeRun(
  page: Page,
  command: string,
  { args, expected, absent }: Run,
): Promise<void> {
  const transcript = page.locator("#transcript");
  await typeLine(page, `${command} ${args}`);
  for (const line of expected) {
    await expect(transcript).toContainText(line);
  }
  if (absent !== undefined) {
    await expect(transcript).not.toContainText(absent);
  }
}

/**
 * Attaches a game's output to the running test, named by its case ID: the
 * evidence of a case that ran as a game of the CLI, not as one command.
 */
export async function attachOutput(stdout: string): Promise<void> {
  const testInfo = test.info();
  const [id] = testInfo.title.split(" ");
  await testInfo.attach(`${id} evidence`, {
    body: stdout,
    contentType: "text/plain",
  });
}
