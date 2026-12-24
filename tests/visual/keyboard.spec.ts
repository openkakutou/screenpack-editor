import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";

/**
 * The keyboard walk, in real Chromium: the new-screenpack name box, the tabs of the right column, a sound
 * played through the page's audio context (measured: its own clock moves, the sound has a length), and the
 * "Make this screen mine" button reached from the list of screens. Nothing here is a stub.
 */

type Page = import("@playwright/test").Page;

/** Tabs until the focus is in (or on) the element matching the selector; fails after `max` presses. */
async function tabTo(page: Page, selector: string, max = 80): Promise<void> {
  for (let i = 0; i < max; i += 1) {
    const there = await page.evaluate((sel) => {
      const active = document.activeElement;
      return (
        active !== null && (active.matches(sel) || active.closest(sel) !== null)
      );
    }, selector);
    if (there) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`the focus did not reach ${selector} in ${max} Tab presses`);
}

async function startFromDefault(page: Page) {
  await page.goto("/");
  await page.locator('wuik-button[data-action="start-default"]').click();
  await expect(
    page.locator('wuik-list-row[data-part="title/logo"]'),
  ).toBeVisible({ timeout: 30_000 });
}

test("a new screenpack is named and created with the keyboard alone", async ({
  page,
}) => {
  await page.goto("/");
  await tabTo(page, '[data-field="newScreenpackName"]');

  await page.keyboard.type("Keyboard pack");
  await page.keyboard.press("Tab");
  await tabTo(page, '[data-action="create-screenpack"]');
  await page.keyboard.press("Enter");

  await expect(page.locator(".workspace__file-name")).toHaveText(
    "Keyboard pack",
    { timeout: 30_000 },
  );
  await expect(page.locator(".workspace__file")).toHaveAttribute(
    "data-state",
    "unsaved",
  );
});

test("the tabs of the right column are walked with the arrow keys", async ({
  page,
}) => {
  await startFromDefault(page);
  await page.getByRole("tab", { name: "Fields" }).focus();

  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Text styles" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.locator(".styles__sample")).toBeVisible();

  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Sounds" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.locator('[data-field="sound.move"]')).toBeVisible();

  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Text styles" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("a sound is really played: the audio context's clock moves and the sound has a length", async ({
  page,
}) => {
  await startFromDefault(page);
  await page.getByRole("tab", { name: "Sounds" }).click();
  await tabTo(page, '[data-action="play-sound"]');

  await page.keyboard.press("Enter");

  const button = page.locator('[data-action="play-sound"]').first();
  await expect(button).toHaveAttribute("data-state", "ended", {
    timeout: 15_000,
  });
  const duration = Number(await button.getAttribute("data-duration"));
  const clock = Number(await button.getAttribute("data-context-time"));
  expect(duration).toBeGreaterThan(0.01);
  // The context's own clock has run at least as long as the sound: it was played, not skipped.
  expect(clock).toBeGreaterThanOrEqual(duration - 0.05);
});

test("a screen taken from the default is made the screenpack's own with the keyboard", async ({
  page,
}) => {
  await startFromDefault(page);
  const files = await page.evaluate(() => {
    const api = (
      globalThis as unknown as {
        OpenKakutouScreenpack: {
          defaultFiles(): { files: Record<string, Uint8Array> };
        };
      }
    ).OpenKakutouScreenpack;
    const out: Record<string, string> = {};
    for (const [name, bytes] of Object.entries(api.defaultFiles().files)) {
      let text = "";
      for (const byte of bytes) text += String.fromCharCode(byte);
      out[name] = btoa(text);
    }
    return out;
  });
  const root = await mkdtemp(path.join(tmpdir(), "screenpack-fixture-"));
  const folder = path.join(root, "mypack");
  for (const [name, data] of Object.entries(files)) {
    if (name === "screens/victory.json") continue;
    await mkdir(path.dirname(path.join(folder, name)), { recursive: true });
    await writeFile(path.join(folder, name), Buffer.from(data, "base64"));
  }

  await page.goto("/");
  await page.setInputFiles('wuik-file-drop-zone input[type="file"]', folder);
  await expect(
    page.locator('wuik-list-row[data-part="title/logo"]'),
  ).toBeVisible({ timeout: 30_000 });
  await expect(
    page.locator('wuik-list-row[data-screen="victory"] wuik-tag'),
  ).toHaveText("Default");

  await page.locator('wuik-list-row[data-screen="victory"] button').focus();
  await page.keyboard.press("Enter");
  await tabTo(page, '[data-action="make-mine"]');
  await page.keyboard.press("Enter");

  await expect(
    page.locator('wuik-list-row[data-screen="victory"] wuik-tag'),
  ).toHaveCount(0);
  await expect(page.locator(".workspace__notice")).toContainText(
    "now the screenpack's own",
  );
  await expect(page.locator(".workspace__file")).toHaveAttribute(
    "data-state",
    "unsaved",
  );
});
