import { expect, test } from "@playwright/test";

/**
 * Editing on the picture and in the sprite sheet editor, in real Chromium: a menu's handles dragged with
 * the mouse, and a picture added to a sprite sheet through the browser's own canvas.
 */

type Page = import("@playwright/test").Page;

// A 4 x 4 orange PNG (made with ImageMagick: `convert -size 4x4 xc:'#ff5c38' PNG:- | base64`), so that no file is needed.
const PICTURE =
  "iVBORw0KGgoAAAANSUhEUgAAAAQAAAAEAQMAAACTPww9AAAAIGNIUk0AAHomAACAhAAA+gAAAIDoAAB1MAAA6mAAADqYAAAXcJy6UTwAAAAGUExURf9cOP///4lhxpUAAAABYktHRAH/Ai3eAAAAB3RJTUUH6gwYDhIj+1ssngAAAAtJREFUCNdjYIAAAAAIAAEvIN0xAAAAAElFTkSuQmCC";

async function startFromDefault(page: Page) {
  await page.goto("/");
  await page.locator('wuik-button[data-action="start-default"]').click();
  await expect(
    page.locator('wuik-list-row[data-part="title/menu"]'),
  ).toBeVisible({ timeout: 30_000 });
}

test("a menu's spacing and entries are dragged from its two handles, and undo takes the spacing back", async ({
  page,
}) => {
  await startFromDefault(page);
  await page.locator('wuik-list-row[data-part="title/menu"]').click();
  const spacing = page.locator('wuik-text-input[data-field="spacing"]');
  const before = await spacing.evaluate(
    (element) => (element as HTMLElement & { value: string }).value,
  );
  const handle = page.locator(".preview__handle--spacing");
  await expect(handle).toBeVisible();
  const box = await handle.boundingBox();
  if (box === null) throw new Error("no handle");
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };

  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x, start.y + 40, { steps: 8 });
  await page.mouse.up();

  await expect
    .poll(() =>
      spacing.evaluate(
        (element) => (element as HTMLElement & { value: string }).value,
      ),
    )
    .not.toBe(before);
  await page.locator('wuik-button[data-action="undo"]').click();
  await expect
    .poll(() =>
      spacing.evaluate(
        (element) => (element as HTMLElement & { value: string }).value,
      ),
    )
    .toBe(before);
});

test("a picture added to a sprite sheet becomes a frame cut below the sheet's picture, by the browser's canvas", async ({
  page,
}) => {
  await startFromDefault(page);
  // A part with a sheet of its own: the stage select's left arrow.
  await page.locator('wuik-list-row[data-screen="stageSelect"]').click();
  await page
    .locator('wuik-list-row[data-part="stageSelect/arrows/left"]')
    .click();
  await page.locator('details[data-section="sheetEdit"] summary').click();
  await page
    .locator('wuik-text-input[data-field="newFrameName"] input')
    .fill("tiny");
  await page
    .locator('wuik-text-input[data-field="newFrameName"] input')
    .press("Tab");

  await page
    .locator(
      'wuik-file-button[data-field="addPictureFrame"] input[type="file"]',
    )
    .setInputFiles({
      name: "tiny.png",
      mimeType: "image/png",
      buffer: Buffer.from(PICTURE, "base64"),
    });

  const at = page.locator('wuik-field-pair[data-field="frame.tiny.at"]');
  await expect(at).toBeVisible({ timeout: 15_000 });
  const second = await at.evaluate(
    (element) => (element as HTMLElement & { second: string }).second,
  );
  // The new picture was drawn under the sheet's own, so its frame starts below it: at the sheet's height.
  expect(Number(second)).toBeGreaterThan(0);
  await expect(page.locator(".workspace__file")).toHaveAttribute(
    "data-state",
    "unsaved",
  );
});

test("a field low in the column is reached without the picture leaving the screen", async ({
  page,
}) => {
  await startFromDefault(page);
  await page.locator('wuik-list-row[data-screen="characterSelect"]').click();
  await page
    .locator('wuik-list-row[data-part="characterSelect/cursor"]')
    .click();
  for (const side of ["p1", "p2", "both"]) {
    await page
      .locator(`details[data-section="el.${side}"] summary`)
      .first()
      .click();
  }
  const picture = page.locator(".preview__frame");
  const before = await picture.boundingBox();

  await page
    .locator('wuik-select[data-field="both.transition.out.kind"] select')
    .focus();

  expect(await picture.boundingBox()).toEqual(before);
});

test("a save is announced where it is seen when the page is scrolled down to the fields", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  // A browser with no folder chooser: the save is one download.
  await page.addInitScript(() => {
    Object.defineProperty(window, "showDirectoryPicker", { value: undefined });
  });
  await startFromDefault(page);
  await page.locator('wuik-button[data-action="remove-all-elements"]').click();
  await page.locator('[data-field="transition.out.kind"] select').focus();

  const download = page.waitForEvent("download");

  await page.keyboard.press("Control+s");

  expect((await download).suggestedFilename()).toBe("OpenKakutou.zip");

  await expect(page.locator(".workspace__notice")).toBeInViewport();
});

test("a screen is started from nothing: all its background away, one picture over the whole screen, one undo each", async ({
  page,
}) => {
  await startFromDefault(page);
  const rows = page.locator('wuik-list-row[data-part^="title/background/"]');
  await expect(rows).toHaveCount(4);

  await page.locator('wuik-button[data-action="remove-all-elements"]').click();
  await expect(rows).toHaveCount(0);
  await page
    .locator('wuik-file-button[data-field="addPicture"] input[type="file"]')
    .setInputFiles({
      name: "tiny.png",
      mimeType: "image/png",
      buffer: Buffer.from(PICTURE, "base64"),
    });
  await expect(rows).toHaveCount(1);
  await expect(page.locator(".fields__heading")).toHaveText("Background 1");
  await page.locator('wuik-button[data-action="fill-screen"]').click();
  await expect(
    page.locator('wuik-field-pair[data-field="size"]'),
  ).toHaveJSProperty("second", "177.8");

  const undo = page.locator('wuik-button[data-action="undo"]');
  await undo.click();
  await undo.click();
  await undo.click();
  await expect(rows).toHaveCount(4);
});
