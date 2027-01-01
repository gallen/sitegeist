<p align="center">
  <img src="media/hero.png" alt="Sitegeist" width="400">
</p>

An AI assistant that lives in your browser sidebar. Built for collaboration, not autonomy theater. You guide, it executes.

Sitegeist can automate repetitive web tasks, extract data from any website, navigate across pages, fill out forms, compare products, compile research, and transform what it finds into documents, spreadsheets, or whatever you need. It works on any website through a Chrome/Edge side panel, using the AI provider of your choice.

Bring your own API key or log in with an existing subscription (Anthropic Claude, OpenAI/ChatGPT, GitHub Copilot, Google Gemini). Your data stays on your machine. Nothing is collected or tracked.

## Web research

Sitegeist prefers background fetching for public articles, documentation, and research links, without changing your active tab. It extracts readable text and source links, then falls back to browser navigation when content requires JavaScript, login, or interaction.

Background requests do not send login cookies or run website scripts. Downloads are limited to 2 MiB, with up to three concurrent requests and a 25-second timeout. PDFs and other documents use the document extraction tool.

## REPL code mode

For multi-step tasks the agent can call tools from JavaScript, filter results locally, and send only selected output to the model. Direct tools and the existing REPL helpers remain available.

```js
const doc = await tools.extract_document({ url: "https://example.org/report.pdf" });
store("report", doc.extractedText);
text(load("report").split("\n").filter(line => line.includes("Total")));
```

Use `api()` to list tools and `api(name)` for an input schema. Nested calls have a 30-second timeout. Use `image(await tools.extract_image({ mode: "screenshot" }))` to include a screenshot in the result.

The bridge is available in the REPL, not inside `browserjs()`. Scripts loaded into the REPL also have access to its tools and stored values. Use only trusted libraries and never store secrets. Storage is in memory and clears on panel reload or session switch.

## Download & Install

Visit [sitegeist.ai](https://sitegeist.ai) for download links and step-by-step installation instructions.

Requires Chrome 141+ or Edge equivalent.

## Development

Clone this repo plus its sibling dependencies into the same parent directory:

```
parent/
  mini-lit/          # https://github.com/badlogic/mini-lit
  pi/                # https://github.com/earendil-works/pi
  pi-web-ui/         # https://github.com/earendil-works/pi-web-ui
  sitegeist/         # this repo
```

Install dependencies in each repo:

```bash
(cd ../mini-lit && npm install)
(cd ../pi && npm install)
(cd ../pi-web-ui && npm install)
npm install
```

`npm install` sets up the Husky pre-commit hook automatically.

Start all dev watchers (mini-lit, pi-ai, pi-agent-core, pi-web-ui, sitegeist extension, marketing site):

```bash
./dev.sh
```

Changes in `../mini-lit`, `../pi`, or `../pi-web-ui` are rebuilt automatically and picked up by the sitegeist watcher.

To run only the extension watcher without dependencies or the marketing site:

```bash
npm run dev
```

### Loading the extension

1. Open `chrome://extensions/` or `edge://extensions/`
2. Enable Developer mode
3. Click Load unpacked
4. Select `sitegeist/dist-chrome/`
5. Click "Details" on the Sitegeist extension and enable:
   - **Allow user scripts**
   - **Allow access to file URLs**

The extension hot-reloads when the dev watcher rebuilds.

### First run

On first launch, Sitegeist prompts you to connect at least one AI provider. You can log in with a subscription or enter an API key.

Some subscription logins require the CORS proxy (configurable in Settings > Proxy). The default proxy is `https://proxy.mariozechner.at/proxy`.

## Checks

```bash
./check.sh
```

Runs formatting, linting, type checking, and background page-fetching tests for the extension, plus checks for the `site/` subproject. Run `npm test` for just the fetching tests.

The Husky pre-commit hook runs the same checks before each commit.

## Building

```bash
npm run build
```

The unpacked extension is written to `dist-chrome/`.

## Updating the website

```bash
cd site && ./run.sh deploy
```

Builds the static site and uploads it to `sitegeist.ai`. Requires SSH access to `slayer.marioslab.io`.

## Releasing

```bash
./release.sh patch   # 1.0.0 -> 1.0.1
./release.sh minor   # 1.0.0 -> 1.1.0
./release.sh major   # 1.0.0 -> 2.0.0
```

Bumps the version in `static/manifest.chrome.json`, commits, tags, and pushes. GitHub Actions builds the extension and creates a release at [github.com/badlogic/sitegeist/releases](https://github.com/badlogic/sitegeist/releases).

## License

AGPL-3.0. See [LICENSE](LICENSE).
