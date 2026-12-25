import { waitForVisualReady } from "@openkakutou/web-ui-kit/testing/visual-preset";
import { expect, test } from "@playwright/test";

/**
 * Visual-regression baselines for the launch screen and the workspace, driven through the app's
 * real "start from the default screenpack" button: the screenpack is the one the library carries,
 * its screens laid out by the real `screenpack` WASM module and painted on the real canvas. The
 * app is served by the plain Vite dev server (see playwright.config.ts).
 */
const CANVAS_SELECTOR = ".preview__canvas";

// 1440 wide, dark: the reference size; the narrower sizes, French and the light theme override it.
test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });

type Page = import("@playwright/test").Page;

/** A cheap fingerprint of what the picture shows, or null while it shows nothing. */
function canvasFingerprint(selector: string): string | null {
  const canvas = document.querySelector<HTMLCanvasElement>(selector);
  const ctx = canvas?.getContext("2d");
  if (!canvas || !ctx) return null;
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let hash = 0;
  let painted = false;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] !== 0) painted = true;
    hash = (hash * 31 + data[i] + data[i + 1] * 3 + data[i + 3] * 7) | 0;
  }
  if (!painted) return null;
  return String(hash);
}

/** Waits for the picture to have painted, then to have come to rest (images and fonts arrive after the first paint). */
async function waitForPicture(page: Page) {
  await page.waitForFunction(canvasFingerprint, CANVAS_SELECTOR, {
    timeout: 15_000,
  });
  let previous = "";
  await expect
    .poll(
      async () => {
        const current = await page.evaluate(canvasFingerprint, CANVAS_SELECTOR);
        const same = current === previous;
        previous = current ?? "";
        return same;
      },
      { timeout: 20_000, intervals: [500] },
    )
    .toBe(true);
}

async function startFromDefault(page: Page) {
  await page.goto("/");
  await page.locator('wuik-button[data-action="start-default"]').click();
  await expect(page.locator(CANVAS_SELECTOR)).toBeVisible({ timeout: 30_000 });
  await waitForPicture(page);
}

async function chooseScreen(page: Page, screen: string) {
  await page.locator(`wuik-list-row[data-screen="${screen}"]`).click();
  await waitForPicture(page);
}

const SCREENS = [
  "title",
  "characterSelect",
  "stageSelect",
  "matchSetup",
  "versus",
  "options",
  "pause",
  "moveList",
  "results",
  "continue",
  "victory",
  "error",
];

test.describe("screenpack editor screens", () => {
  test("launch screen matches its baseline", async ({ page }) => {
    await page.goto("/");
    await waitForVisualReady(page);

    await expect(page).toHaveScreenshot("launch-screen.png");
  });

  test("workspace matches its baseline with a part chosen and outlined", async ({
    page,
  }) => {
    await startFromDefault(page);
    await page.locator('wuik-list-row[data-part="title/logo"]').click();
    await waitForPicture(page);
    await waitForVisualReady(page);

    await expect(page).toHaveScreenshot("workspace-selected.png");
  });

  for (const screen of SCREENS) {
    test(`the picture of the ${screen} screen matches its baseline`, async ({
      page,
    }) => {
      await startFromDefault(page);
      await chooseScreen(page, screen);
      await waitForVisualReady(page);

      await expect(page.locator(".preview__frame")).toHaveScreenshot(
        `picture-${screen}.png`,
      );
    });
  }

  test("a drag moves a part, shows in the unsaved mark and the fields, and undo takes it back", async ({
    page,
  }) => {
    await startFromDefault(page);
    const before = await page.evaluate(canvasFingerprint, CANVAS_SELECTOR);
    const frame = page.locator(".preview__frame");
    const box = await frame.boundingBox();
    if (box === null) throw new Error("no picture");
    // The logo hangs from the top centre, 14 units down.
    const start = { x: box.x + box.width / 2, y: box.y + box.height * 0.2 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x + 60, start.y + 30, { steps: 8 });
    await page.mouse.up();

    await expect(page.locator(".workspace__file")).toHaveAttribute(
      "data-state",
      "unsaved",
    );
    await expect(page.locator(".fields__heading")).toHaveText("Logo");
    await expect
      .poll(() => page.evaluate(canvasFingerprint, CANVAS_SELECTOR), {
        timeout: 10_000,
      })
      .not.toBe(before);
    await waitForPicture(page);
    await waitForVisualReady(page);
    await expect(page).toHaveScreenshot("workspace-dragged.png");

    await page.locator('wuik-button[data-action="undo"]').click();
    await expect(page.locator(".workspace__file")).toHaveAttribute(
      "data-state",
      "saved",
    );
    await expect
      .poll(() => page.evaluate(canvasFingerprint, CANVAS_SELECTOR), {
        timeout: 10_000,
      })
      .toBe(before);
  });

  test("the arrow keys move the chosen part and Tab goes through the parts", async ({
    page,
  }) => {
    await startFromDefault(page);
    await page.locator(".preview__frame").focus();

    await page.keyboard.press("Tab");
    await expect(page.locator(".fields__heading")).toHaveText("Background 1");
    // the title's background holds four elements (ground, grid, a band for each side), then the logo
    for (let tab = 0; tab < 4; tab += 1) {
      await page.keyboard.press("Tab");
    }
    await expect(page.locator(".fields__heading")).toHaveText("Logo");
    await page.keyboard.press("Shift+ArrowDown");

    await expect(
      page.locator('wuik-field-pair[data-field="offset"]'),
    ).toHaveJSProperty("second", "24");
  });

  test("the text styles tab and the sounds tab match their baselines", async ({
    page,
  }) => {
    await startFromDefault(page);

    await page.getByRole("tab", { name: "Text styles" }).click();
    await waitForVisualReady(page);
    await expect(page).toHaveScreenshot("workspace-text-styles.png");

    await page.getByRole("tab", { name: "Sounds" }).click();
    await waitForVisualReady(page);
    await expect(page).toHaveScreenshot("workspace-sounds.png");
  });

  test("a text style's size changes the picture and undo takes it back", async ({
    page,
  }) => {
    await startFromDefault(page);
    const before = await page.evaluate(canvasFingerprint, CANVAS_SELECTOR);
    await page.getByRole("tab", { name: "Text styles" }).click();
    const size = page.locator('wuik-text-input[data-field="size"] input');

    await size.fill("6");
    await size.press("Tab");

    await expect(page.locator(".workspace__file")).toHaveAttribute(
      "data-state",
      "unsaved",
    );
    await expect
      .poll(() => page.evaluate(canvasFingerprint, CANVAS_SELECTOR), {
        timeout: 10_000,
      })
      .not.toBe(before);
    await page.locator('wuik-button[data-action="undo"]').click();
    await expect
      .poll(() => page.evaluate(canvasFingerprint, CANVAS_SELECTOR), {
        timeout: 10_000,
      })
      .toBe(before);
  });

  for (const side of ["1", "2"]) {
    test(`the character select shows player ${side}'s team menu open, as the game does`, async ({
      page,
    }) => {
      await startFromDefault(page);
      await chooseScreen(page, "characterSelect");
      await page
        .locator(".workspace__control")
        .nth(1)
        .locator("select")
        .selectOption(`team${side}`);
      await waitForPicture(page);
      await waitForVisualReady(page);

      await expect(
        page.locator('wuik-list-row[data-part="characterSelect/teamMenu"]'),
      ).toBeVisible();
      await expect(
        page.locator(
          `wuik-list-row[data-part="characterSelect/portrait/p${side}"]`,
        ),
      ).toHaveCount(0);
      await expect(page.locator(".preview__frame")).toHaveScreenshot(
        `picture-characterSelect-team${side}.png`,
      );
    });
  }

  test("the title shows in its press-start phase at 4:3, as the game's capture does", async ({
    page,
  }) => {
    await startFromDefault(page);
    await page
      .locator(".workspace__control")
      .first()
      .locator("select")
      .selectOption("4:3");
    await page
      .locator(".workspace__control")
      .nth(1)
      .locator("select")
      .selectOption("pressStart");
    await waitForPicture(page);
    await waitForVisualReady(page);

    const box = await page.locator(".preview__frame").boundingBox();
    expect(
      Math.abs((box?.width ?? 0) / (box?.height ?? 1) - 4 / 3),
    ).toBeLessThan(0.02);
    await expect(
      page.locator('wuik-list-row[data-part="title/pressStart"]'),
    ).toBeVisible();
    await expect(
      page.locator('wuik-list-row[data-part="title/menu"]'),
    ).toHaveCount(0);
    await expect(page.locator(".preview__frame")).toHaveScreenshot(
      "picture-title-press-start-4x3.png",
    );
  });

  test("the parts are listed under their own screen", async ({ page }) => {
    await startFromDefault(page);

    const rows = await page
      .locator(".workspace__screens > wuik-list-row")
      .evaluateAll((list) =>
        list.map(
          (row) =>
            (row as HTMLElement).dataset.screen ??
            `part:${(row as HTMLElement).dataset.part}`,
        ),
      );
    expect(rows.slice(0, 3)).toEqual([
      "title",
      "part:title/background/0",
      "part:title/background/1",
    ]);
    expect(rows).toContain("characterSelect");
    expect(rows.filter((row) => row.startsWith("part:"))).toHaveLength(
      rows.filter((row) => row.startsWith("part:title/")).length,
    );
  });

  test("the picture is as wide as its pane allows, at 1440 and at 1024", async ({
    page,
  }) => {
    await startFromDefault(page);
    const wide = await page.locator(".preview__frame").boundingBox();
    expect(wide?.width ?? 0).toBeGreaterThan(850);

    await page.setViewportSize({ width: 1024, height: 768 });
    await waitForPicture(page);
    const narrow = await page.locator(".preview__frame").boundingBox();
    expect(narrow?.width ?? 0).toBeGreaterThan(740);
  });

  test("workspace stays inside the screen at 390 wide, the picture first", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await startFromDefault(page);
    await waitForVisualReady(page);

    const scrollWidth = await page.evaluate(
      () => document.documentElement.scrollWidth,
    );
    expect(scrollWidth).toBeLessThanOrEqual(390);
    await expect(page).toHaveScreenshot("workspace-390.png");
  });

  test("workspace at 1024 wide", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await startFromDefault(page);
    await waitForVisualReady(page);

    await expect(page).toHaveScreenshot("workspace-1024.png");
  });
});

test.describe("in French", () => {
  test.use({ locale: "fr-FR" });

  test("the launch screen and the workspace speak French", async ({ page }) => {
    await page.goto("/");
    await waitForVisualReady(page);
    await expect(page).toHaveScreenshot("launch-screen-fr.png");

    await startFromDefault(page);
    await page.locator('wuik-list-row[data-part="title/logo"]').click();
    await waitForPicture(page);
    await waitForVisualReady(page);
    await expect(page).toHaveScreenshot("workspace-fr.png");
  });
});

test.describe("light theme", () => {
  test.use({ colorScheme: "light" });

  test("the workspace in the light theme", async ({ page }) => {
    await startFromDefault(page);
    await page.locator('wuik-list-row[data-part="title/logo"]').click();
    await waitForPicture(page);
    await waitForVisualReady(page);

    await expect(page).toHaveScreenshot("workspace-light.png");
  });

  test("the theme switch changes the theme and keeps it", async ({ page }) => {
    await page.goto("/");
    const theme = () =>
      page.evaluate(() => document.documentElement.dataset.theme);
    expect(await theme()).toBe("light");

    await page.locator("wuik-theme-switch").click();

    expect(await theme()).toBe("dark");
  });
});
