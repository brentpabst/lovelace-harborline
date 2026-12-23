/** Optional third-party test fixture, never bundled in a Harborline artifact. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import type { Page } from "playwright";

export const calendarProFixturePath =
  process.env.HARBORLINE_TEST_CALENDAR_PRO_MODULE;
const expectedDigest =
  "2fb1bc91489fe9f770688cceb2579a18988c512cb05de2971560ff8aff884c6b";

export async function readCalendarProFixture() {
  if (!calendarProFixturePath) return undefined;
  const bundle = await readFile(calendarProFixturePath);
  assert.equal(
    createHash("sha256").update(bundle).digest("hex"),
    expectedDigest,
    "Calendar Card Pro fixture must be exact official v7.1.0 release",
  );
  return bundle;
}

export async function loadCalendarProFixture(page: Page) {
  const bundle = await readCalendarProFixture();
  if (!bundle) return false;
  if (
    !(await page.evaluate(() =>
      Boolean(customElements.get("calendar-card-pro")),
    ))
  ) {
    await page.route("**/fixture-calendar-pro.js", (route) =>
      route.fulfill({ body: bundle, contentType: "text/javascript" }),
    );
    await page.addScriptTag({
      url: "/fixture-calendar-pro.js",
      type: "module",
    });
  }
  await page.waitForFunction(() =>
    Boolean(customElements.get("calendar-card-pro")),
  );
  return true;
}
