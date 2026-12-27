// Drives the browser terminal the way a person does: click, type, Enter.
// The typed shell is at /?mode=shell; plain / is the arrow-key menu.
import { expect } from "@playwright/test";

/**
 * Opens the page and waits for the shell prompt.
 *
 * @param {import("@playwright/test").Page} page
 * @param {{ animation?: string, emoji?: boolean }} [options] animation: a
 *   speed (fast, normal, slow) to pace the rounds as a person sees them;
 *   emoji: the emoji markers. Both off by default, so the tests stay fast.
 */
export async function openTerminal(page, { animation, emoji } = {}) {
  const speed = animation === undefined ? "" : `&animation=${animation}`;
  const word = emoji ? "on" : "off";
  const marks = emoji === undefined ? "" : `&emoji=${word}`;
  await page.goto(`/?mode=shell${speed}${marks}`);
  await expect(page.locator("#transcript")).toContainText("mystery> ");
  await page.locator("#terminal").click();
}

/**
 * @param {import("@playwright/test").Page} page
 * @param {string} line
 */
export async function typeLine(page, line) {
  await page.keyboard.type(line);
  await page.keyboard.press("Enter");
}
