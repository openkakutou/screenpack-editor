---
status: todo
---
# Check the pin of the screenpack release

## Description
The workflow pins `screenpack` v0.13.0 (draw with its state argument, default files). Check its release assets are listed and CI is green with them.

## Acceptance Criteria
- [ ] `npm run wasm:download -- v0.13.0` fetches the module
- [ ] CI is green with the pin
