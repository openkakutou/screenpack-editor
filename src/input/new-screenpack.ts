// A new screenpack from a name: the game's default screenpack under the person's own name, every
// screen and every file of it the new screenpack's own, none written yet (the first save writes
// them all, in a folder the person picks).
import { setScreenpackDocument } from "../document/screenpack-document-store.ts";
import { loadDefaultPack } from "../shell/default-pack.ts";
import {
  type ScreenpackBridgeOptions,
  createScreenpack,
  loadScreenpack,
} from "../wasm/screenpack-bridge.ts";
import type { Problem } from "../wasm/types.ts";

export interface NewScreenpackDetails {
  name: string;
  author?: string;
  version?: string;
}

/** The format asks for an author: not the default screenpack's, who did not make this one. */
const NO_AUTHOR = "Anonymous";

export type NewOutcome =
  | { status: "opened" }
  | { status: "no-name" }
  | { status: "refused"; message: string; problems: Problem[] };

export async function createNewScreenpack(
  details: NewScreenpackDetails,
  options: { bridgeOptions?: ScreenpackBridgeOptions } = {},
): Promise<NewOutcome> {
  const name = details.name.trim();
  if (name === "") {
    return { status: "no-name" };
  }
  const defaults = await loadDefaultPack(options.bridgeOptions);
  const model = structuredClone(defaults.model);
  model.name = name;
  model.author = NO_AUTHOR;
  if (details.author !== undefined && details.author.trim() !== "") {
    model.author = details.author.trim();
  }
  if (details.version !== undefined && details.version.trim() !== "") {
    model.version = details.version.trim();
  }
  const created = await createScreenpack(model, options.bridgeOptions);
  if (!created.ok) {
    return {
      status: "refused",
      message: created.error,
      problems: created.problems,
    };
  }
  const files = { ...defaults.files, ...created.files };
  const loaded = await loadScreenpack(files, options.bridgeOptions);
  if (!loaded.ok) {
    return {
      status: "refused",
      message: loaded.error,
      problems: loaded.problems,
    };
  }
  setScreenpackDocument({
    name: loaded.model.name,
    files,
    model: loaded.model,
    fromDefault: [],
    origin: "new",
    added: new Set(Object.keys(files)),
  });
  return { status: "opened" };
}
