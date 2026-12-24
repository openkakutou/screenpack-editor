# Module: wasm
**Role:** Bridge to the screenpack module (`src/wasm/`): `loadScreenpack`, `resolveScreenpack`, `saveScreenpack`, `defaultScreenpackFiles`, `drawScreen`. Each returns `{ok, ...}` or `{ok: false, error, problems}` (problems have file, path, reason, line); a module that cannot start rejects.
