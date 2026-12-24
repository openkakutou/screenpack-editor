import { waitForVisualReady } from "@openkakutou/web-ui-kit/testing/visual-preset";
import { expect, test } from "@playwright/test";

/**
 * What a screen reader is given: the accessibility tree Chromium builds for each part of the app
 * (Playwright's `ariaSnapshot`: role, accessible name, state), one YAML file per part, as the kit's
 * own `tests/visual/aria-tree.spec.ts` does for its dev page. A name that disappears, a role that
 * changes or a state that is no longer exposed shows up as a diff, which no screenshot sees. The
 * files are made in the pinned container with `--update-snapshots`, and read.
 */

type Page = import("@playwright/test").Page;

async function startFromDefault(page: Page) {
  await page.goto("/");
  await page.locator('wuik-button[data-action="start-default"]').click();
  await expect(page.locator(".preview__canvas")).toBeVisible({
    timeout: 30_000,
  });
  await expect(
    page.locator('wuik-list-row[data-part="title/logo"]'),
  ).toBeVisible({ timeout: 30_000 });
  await waitForVisualReady(page);
}

test("the launch screen has the accessibility tree its snapshot says", async ({
  page,
}) => {
  await page.goto("/");
  await waitForVisualReady(page);

  await expect(page.locator(".launch-screen__card")).toMatchAriaSnapshot({
    name: "launch-screen.aria.yml",
  });
});

test("the toolbar has the accessibility tree its snapshot says", async ({
  page,
}) => {
  await startFromDefault(page);

  await expect(page.locator("wuik-toolbar")).toMatchAriaSnapshot({
    name: "toolbar.aria.yml",
  });
});

test("the screens and their parts have the accessibility tree their snapshot says", async ({
  page,
}) => {
  await startFromDefault(page);

  await expect(page.locator(".workspace__lists")).toMatchAriaSnapshot({
    name: "screens-list.aria.yml",
  });
});

test("the picture and its controls have the accessibility tree their snapshot says", async ({
  page,
}) => {
  await startFromDefault(page);

  await expect(page.locator(".workspace__preview")).toMatchAriaSnapshot({
    name: "picture.aria.yml",
  });
});

test("the fields of a part, the screen's settings, the text styles and the sounds have their trees", async ({
  page,
}) => {
  await startFromDefault(page);
  await expect(page.locator(".workspace__fields")).toMatchAriaSnapshot({
    name: "fields-screen.aria.yml",
  });

  await page.locator('wuik-list-row[data-part="title/menu"]').click();
  await expect(page.locator(".fields__heading").first()).toHaveText("Menu");
  await expect(page.locator(".workspace__fields")).toMatchAriaSnapshot({
    name: "fields-menu.aria.yml",
  });

  await page.getByRole("tab", { name: "Text styles" }).click();
  await expect(page.locator(".workspace__fields")).toMatchAriaSnapshot({
    name: "text-styles.aria.yml",
  });

  await page.getByRole("tab", { name: "Sounds" }).click();
  await expect(page.locator(".workspace__fields")).toMatchAriaSnapshot({
    name: "sounds.aria.yml",
  });
});

test("the open dialog, the discard dialog and the shortcuts dialog have their trees", async ({
  page,
}) => {
  await startFromDefault(page);

  await page.locator('wuik-button[data-action="open-screenpack"]').click();
  await expect(page.locator("wuik-dialog[open]")).toMatchAriaSnapshot({
    name: "open-dialog.aria.yml",
  });
  await page.keyboard.press("Escape");

  await page.locator('wuik-button[data-action="show-shortcuts"]').click();
  await expect(page.locator("wuik-dialog[open]")).toMatchAriaSnapshot({
    name: "shortcuts-dialog.aria.yml",
  });
  await page.keyboard.press("Escape");

  await page.locator('wuik-list-row[data-part="title/logo"]').click();
  await page.locator(".preview__frame").focus();
  await page.keyboard.press("ArrowDown");
  await page.locator('wuik-button[data-action="open-screenpack"]').click();
  await expect(page.locator("wuik-dialog[open]")).toMatchAriaSnapshot({
    name: "discard-dialog.aria.yml",
  });
});

test("a refused save lists its problems with a button to open each field", async ({
  page,
}) => {
  await startFromDefault(page);
  await page.locator('wuik-list-row[data-part="title/logo"]').click();
  await page
    .locator('wuik-select[data-field="anchor"] select')
    .selectOption("top")
    .catch(() => undefined);

  // A value the library refuses: a font size of zero leaves the style without the size it needs.
  await page.getByRole("tab", { name: "Text styles" }).click();
  await page.locator('wuik-text-input[data-field="size"] input').fill("0");
  await page.locator('wuik-text-input[data-field="size"] input').press("Tab");
  await page.locator('wuik-button[data-action="save"]').click();

  await expect(page.locator(".workspace__notice")).toMatchAriaSnapshot({
    name: "refused-save.aria.yml",
  });
});
