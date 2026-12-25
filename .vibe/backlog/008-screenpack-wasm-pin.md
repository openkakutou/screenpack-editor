---
status: todo
---
# Check the pin of the screenpack release

## Description
The workflow pins `screenpack` v0.17.0. Check its release assets are listed and CI is green with them.

## Acceptance Criteria
- [x] `npm run wasm:download -- v0.17.0` fetches the module
- [ ] CI is green with the pin
