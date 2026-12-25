// Bridge to the `screenpack` library's WebAssembly module (github.com/openkakutou/screenpack):
// loads its `wasm_exec.js`, instantiates `screenpack.wasm` and wraps the global
// `OpenKakutouScreenpack` calls. Same loading as the other apps' bridges (injectable fetches,
// `new Function(source)()`, `go.run` not awaited, one memoized instantiation). A call the module
// reports an error for gives `{ ok: false }`; one that cannot start the module rejects.
import type { Drawing, FileMap, Model, Problem, ScreenName } from "./types.ts";

const DEFAULT_WASM_EXEC_URL = "./wasm/screenpack/wasm_exec.js";
const DEFAULT_WASM_BINARY_URL = "./wasm/screenpack/screenpack.wasm";

interface GoRuntime {
  importObject: WebAssembly.Imports;
  run(instance: WebAssembly.Instance): Promise<void>;
}

interface Raw {
  error: string | null;
  problems?: string | null;
}

interface OpenKakutouScreenpackGlobal {
  load(
    files: FileMap,
  ): Raw & { screenpack: string | null; warnings: string | null };
  resolve(files: FileMap): Raw & {
    screens: string | null;
    fromDefault: string | null;
  };
  save(
    files: FileMap,
    model: string,
  ): Raw & {
    files: FileMap | null;
    changed: string | null;
    removed: string | null;
  };
  create(
    model: string,
  ): Raw & { files: FileMap | null; changed: string | null };
  defaultFiles(): Raw & { files: FileMap | null };
  draw(
    files: FileMap,
    model: string,
    screen: string,
    width: number,
    height: number,
    elapsedMs: number,
    state: string,
  ): Raw & { drawing: string | null };
}

export interface ScreenpackBridgeOptions {
  /** Fetches `wasm_exec.js`'s source text. */
  fetchWasmExecSource?: () => Promise<string>;
  /** Fetches `screenpack.wasm`'s bytes. */
  fetchWasmBytes?: () => Promise<Uint8Array>;
}

export type Failure = {
  ok: false;
  error: string;
  /** What is wrong in the screenpack, with file and line, when the module says. */
  problems: Problem[];
};

async function fetchOk(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(
      `failed to fetch ${url}: ${response.status} ${response.statusText}`,
    );
  }
  return response;
}

let readyPromise: Promise<void> | null = null;

async function instantiate(options: ScreenpackBridgeOptions): Promise<void> {
  const source =
    options.fetchWasmExecSource ??
    (async () => (await fetchOk(DEFAULT_WASM_EXEC_URL)).text());
  const bytes =
    options.fetchWasmBytes ??
    (async () =>
      new Uint8Array(
        await (await fetchOk(DEFAULT_WASM_BINARY_URL)).arrayBuffer(),
      ));
  new Function(await source())();
  const Go = (globalThis as unknown as { Go: new () => GoRuntime }).Go;
  const go = new Go();
  const { instance } = await WebAssembly.instantiate(
    (await bytes()) as BufferSource,
    go.importObject,
  );
  // Not awaited: Go's main() registers the global, then blocks for good.
  void go.run(instance);
}

function ready(
  options: ScreenpackBridgeOptions,
): Promise<OpenKakutouScreenpackGlobal> {
  if (!readyPromise) {
    readyPromise = instantiate(options).catch((err: unknown) => {
      readyPromise = null;
      throw err;
    });
  }
  return readyPromise.then(
    () =>
      (
        globalThis as unknown as {
          OpenKakutouScreenpack: OpenKakutouScreenpackGlobal;
        }
      ).OpenKakutouScreenpack,
  );
}

/** Resets the memoized instantiation. Test-only. */
export function resetScreenpackBridgeForTests(): void {
  readyPromise = null;
}

function failure(raw: Raw): Failure {
  const problems = raw.problems ? (JSON.parse(raw.problems) as Problem[]) : [];
  return { ok: false, error: raw.error ?? "unknown error", problems };
}

export type Loaded = { ok: true; model: Model; warnings: Problem[] } | Failure;

/** Reads a screenpack's files: the model, or every problem found. */
export async function loadScreenpack(
  files: FileMap,
  options: ScreenpackBridgeOptions = {},
): Promise<Loaded> {
  const api = await ready(options);
  const raw = api.load(files);
  if (raw.error !== null || raw.screenpack === null) {
    return failure(raw);
  }
  return {
    ok: true,
    model: JSON.parse(raw.screenpack) as Model,
    warnings: raw.warnings ? (JSON.parse(raw.warnings) as Problem[]) : [],
  };
}

export type Resolved =
  | { ok: true; screens: Record<string, unknown>; fromDefault: string[] }
  | Failure;

/** The screens a screenpack takes from the default one: "title" for a whole screen, "title/logo" for a part. */
export async function resolveScreenpack(
  files: FileMap,
  options: ScreenpackBridgeOptions = {},
): Promise<Resolved> {
  const api = await ready(options);
  const raw = api.resolve(files);
  if (raw.error !== null || raw.screens === null || raw.fromDefault === null) {
    return failure(raw);
  }
  return {
    ok: true,
    screens: JSON.parse(raw.screens) as Record<string, unknown>,
    fromDefault: JSON.parse(raw.fromDefault) as string[],
  };
}

export type Saved =
  | { ok: true; files: FileMap; changed: string[]; removed: string[] }
  | Failure;

/** Writes an edited model over the files it was read from: only the lines of the edits change. */
export async function saveScreenpack(
  files: FileMap,
  model: Model,
  options: ScreenpackBridgeOptions = {},
): Promise<Saved> {
  const api = await ready(options);
  const raw = api.save(files, JSON.stringify(model));
  if (raw.error !== null || raw.files === null) {
    return failure(raw);
  }
  return {
    ok: true,
    files: raw.files,
    changed: JSON.parse(raw.changed ?? "[]") as string[],
    removed: JSON.parse(raw.removed ?? "[]") as string[],
  };
}

export type DefaultFiles = { ok: true; files: FileMap } | Failure;

/** Every file of the default screenpack, assets included. */
export async function defaultScreenpackFiles(
  options: ScreenpackBridgeOptions = {},
): Promise<DefaultFiles> {
  const api = await ready(options);
  const raw = api.defaultFiles();
  if (raw.error !== null || raw.files === null) {
    return failure(raw);
  }
  return { ok: true, files: raw.files };
}

/** The state a screen is shown in: the title's prompt or menu, how many players pick on the select, the side that won. */
export interface DrawState {
  pressStart?: boolean;
  players?: 1 | 2;
  /** The side whose team menu is open on the select (a library before v0.18.0 always draws player 1's). */
  teamMenu?: 1 | 2;
  /** The side that won (results, victory) or that continues (continue). */
  side?: 1 | 2;
}

export type Drawn = { ok: true; drawing: Drawing } | Failure;

/** A screen of the model, laid out as the game does at a size, with sample content. */
export async function drawScreen(
  files: FileMap,
  model: Model,
  screen: ScreenName,
  width: number,
  height: number,
  elapsedMs: number,
  state: DrawState = {},
  options: ScreenpackBridgeOptions = {},
): Promise<Drawn> {
  const api = await ready(options);
  const raw = api.draw(
    files,
    JSON.stringify(model),
    screen,
    width,
    height,
    elapsedMs,
    JSON.stringify(state),
  );
  if (raw.error !== null || raw.drawing === null) {
    return failure(raw);
  }
  return { ok: true, drawing: JSON.parse(raw.drawing) as Drawing };
}

export type Created = { ok: true; files: FileMap } | Failure;

/** Writes a screenpack that has no files yet from its model: the JSON files, laid out and checked. */
export async function createScreenpack(
  model: Model,
  options: ScreenpackBridgeOptions = {},
): Promise<Created> {
  const api = await ready(options);
  const raw = api.create(JSON.stringify(model));
  if (raw.error !== null || raw.files === null) {
    return failure(raw);
  }
  return { ok: true, files: raw.files };
}
