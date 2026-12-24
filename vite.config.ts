import { defineConfig } from "vite";
import { configDefaults } from "vitest/config";

export default defineConfig({
  base: "./",
  test: {
    environment: "jsdom",
    // The first test of a file starts the 9 MB WebAssembly module, slow on a busy machine.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // tests/visual/**/*.visual.spec.ts are Playwright specs (npm run
    // test:visual), not Vitest ones -- excluded here so `npm test` doesn't
    // try to run them under jsdom, where their `@playwright/test` `page`
    // fixture doesn't exist. Mirrors `web-ui-kit`'s and every sibling app's
    // own identical exclusion.
    exclude: [...configDefaults.exclude, "tests/visual/**"],
  },
});
