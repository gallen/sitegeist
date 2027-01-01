# Changelog

## [Unreleased]

## [1.5.0] - 2026-12-31

### Added
- REPL code mode with approved tool calls, schema discovery, temporary session storage, image output and bounded text results.

## [1.4.3] - 2026-12-15
### Changed
- Upgrade pi dependencies to 1.10.0

## [1.4.2] - 2026-11-26
### Fixed
- Fix type error in sidepanel.ts

## [1.4.1] - 2026-10-17
### Changed
- Upgrade pi dependencies to 1.3.0

## [1.4.0] - 2026-10-17
### Added
- Background web research with `fetch_page` and a REPL helper: readable text and source links without changing browser tabs, bounded concurrent requests, cancellation, and browser fallback guidance.

## [1.3.6] - 2026-10-02
### Changed
- Upgrade pi dependencies to 1.0.0

## [1.3.5] - 2026-09-28

### Fixed
- Restore browser tool access and system instructions after the pi 0.87.1 upgrade by preserving system messages sent to the model.

## [1.3.4] - 2026-09-25
### Changed
- Upgrade pi dependencies to 0.87.1.

## [1.3.3] - 2026-07-18
### Changed
- Upgrade pi dependencies to 0.80.10.

## [1.3.2] - 2026-05-21

### Fixed
- Build break on github workflow (pi-web-ui used wrong npm registry)

## [1.3.1] - 2026-05-21

### Fixed
- Build break on github workflow (pi package rename, pi-web-ui seperate repo)

## [1.3.0] - 2026-05-21

### Changed
- Upgrade dependencies for pi-web-ui breaking up from pi main repo.

## [1.2.1] - 2026-05-04

### Fixed
- User message not showing up in chat thread when user finish typing before the agent responds (make message list immutable in web-ui package) 

## [1.2.0] - 2026-05-01

- Add custom provider and model support.

## [1.1.2] - 2026-04-28

## [1.1.1] - 2026-04-28

## [1.1.0] - 2026-04-28

### Added

- Add image input support.

### Fixed

- Fix agent state data structure changes for new pi-momo version.
- Taking screenshot not working for new tabs (change host permissions to all_urls)

## [1.0.0] - 2026-03-15

### Added

- Browser-based OAuth login for Anthropic (Claude Pro/Max), OpenAI Codex (ChatGPT Plus/Pro), GitHub Copilot, and Google Gemini CLI
- Combined "API Keys & OAuth" settings tab with subscription login and API key entry
- Welcome setup dialog on first launch when no providers are configured
- Auto-select default model for the first provider with a key
- Provider and auth type indicator in the header bar
- Image extraction tool (`extract_image`) with selector and screenshot modes
- Subsequence-based fuzzy search in the model selector
- CORS proxy warning in OAuth sections (orange when enabled, red when disabled)
- GitHub Actions workflow for tagged releases
- `release.sh` script for version bumping and tagged releases

### Changed

- Default model changed to `claude-sonnet-4-6` with `medium` thinking level
- CORS proxy enabled by default
- Model selector only shows models from providers with configured keys
- API key prompt dialog now shows both OAuth login and API key entry for supported providers
- Tool execution set to sequential mode (parallel caused rendering issues in sidebar)
- Site converted to static (removed backend, admin, waitlist signups)
- Download links point to GitHub Releases
- License changed from MIT to AGPL-3.0

### Fixed

- Settings dialog tabs not responding to clicks (upstream `pi-web-ui` built with `tsgo` broke Lit decorator reactivity)
- CORS proxy toggle not updating (same root cause)
- Proxy not applied to API requests (esbuild bundled duplicate `streamSimple` references, breaking identity check)
- Model selector button not updating after picking a model (added `state_change` event to Agent)
- Duplicate tool component rendering during streaming (cleared streaming container on `message_end`)
- Screenshot tool capturing sidepanel instead of the webpage
