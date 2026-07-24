# Sprint 1 — CLI Foundation & Dev Server

| Field           | Value                          |
| --------------- | ------------------------------ |
| Sprint          | 1                              |
| Duration        | 1.5 weeks                     |
| Goal            | `npx statelab dev` launches a local dev server and opens an empty dashboard shell |
| Status          | [ ] Not Started                |
| Depends On      | Sprint 0                       |
| Blocks          | Sprint 2, Sprint 3             |

---

## Objective

Build the CLI entry point that developers run. When a developer types `npx statelab dev`, it should:
1. Start a local Vite dev server
2. Open the browser to `http://localhost:5173` (or next available port)
3. Show the empty dashboard shell (sidebar, main area, right panel layout)

No component loading or scenario logic yet — just the runnable skeleton.

---

## Tech Stack Used This Sprint

| Layer               | Choice            | Why                                                    |
| ------------------- | ----------------- | ------------------------------------------------------ |
| CLI Framework       | `cac` (or `commander`) | Lightweight, TypeScript-friendly, no bloat      |
| Dev Server          | Vite 5            | Fast HMR, native ESM, plugin system for iframe runtime |
| Dashboard UI        | React 18 + TypeScript | Component-based, matches target audience         |
| Styling             | Tailwind CSS 4    | Utility-first, fast iteration, dark mode built-in      |
| Layout              | CSS Grid + Flexbox | Resizable panels need precise layout control          |
| Panel Resizing      | `react-resizable-panels` | Mature, accessible, handles edge cases        |
| Port Detection      | `detect-port`     | Find available port if default is taken                |
| Browser Open        | `open`            | Cross-platform browser launch                          |
| Config File         | `statelab.config.ts` | Project-level configuration                        |

---

## Tasks

### 1.1 — CLI Entry Point (`@statelab/cli`)

- [ ] Create `src/index.ts` with hashbang `#!/usr/bin/env node`
- [ ] Parse commands using `cac`:
  - `statelab dev` — start dev server (primary command)
  - `statelab --version` — print version from `package.json`
  - `statelab --help` — print help text
- [ ] `dev` command accepts options:
  - `--port <number>` — default `5173`
  - `--host <string>` — default `localhost`
  - `--open` / `--no-open` — auto-open browser, default `true`
  - `--config <path>` — path to config file, default `statelab.config.ts`
- [ ] On `statelab dev`:
  1. Print banner: `StateLab v0.1.0 — starting dev server...`
  2. Detect available port (fallback if default taken)
  3. Start Vite dev server programmatically
  4. Print: `Dashboard ready at http://localhost:<port>`
  5. Open browser (if `--open`)
  6. Handle `SIGINT` / `SIGTERM` for graceful shutdown
- [ ] Add `bin` field to `package.json` pointing to `dist/index.js`
- [ ] Add `tsup` or `unbuild` for CLI bundling (single file output, no external deps issue)

**Edge cases:**
- Port already in use — detect and increment, print warning: `Port 5173 in use, using 5174`
- No default browser — catch `open` error, print URL only
- Running from project root vs subdirectory — resolve config path relative to `process.cwd()`
- Windows path separators — use `path.resolve()` everywhere, never hardcode `/`
- User presses Ctrl+C — must shut down Vite server cleanly, not leave zombie process
- Running without `node_modules` — print clear error: `Run 'npm install' first`
- Global install vs `npx` — both must work, test both paths
- Conflicting `statelab` binary name — check npm registry, name is available

### 1.2 — Configuration File Loading

- [ ] Define `StatelabConfig` interface in `@statelab/shared`:
  ```ts
  interface StatelabConfig {
    /** Glob patterns to find component files */
    include: string[]
    /** Glob patterns to exclude */
    exclude: string[]
    /** Port for dev server */
    port: number
    /** Directory for scenario files */
    scenarioDir: string
    /** Directory for screenshots */
    screenshotDir: string
    /** Viewport presets */
    viewports: Record<string, { width: number; height: number }>
    /** Custom Vite config overrides */
    vite: Record<string, unknown>
  }
  ```
- [ ] Default config values:
  ```ts
  {
    include: ["src/**/*.{tsx,jsx}"],
    exclude: ["**/*.test.*", "**/*.spec.*", "**/node_modules/**"],
    port: 5173,
    scenarioDir: "statelab",
    screenshotDir: "statelab/screenshots",
    viewports: {
      mobile: { width: 320, height: 568 },
      tablet: { width: 768, height: 1024 },
      desktop: { width: 1440, height: 900 }
    },
    vite: {}
  }
  ```
- [ ] Config loader:
  - Look for `statelab.config.ts`, `.statelabrc.ts`, `statelab.config.js`, `.statelabrc.js`
  - Use `jiti` or `bundle-require` to load TypeScript config files at runtime
  - Deep merge user config with defaults
  - Validate with `zod` schema, throw clear errors on invalid values
- [ ] Export `defineConfig` helper for autocomplete:
  ```ts
  export function defineConfig(config: Partial<StatelabConfig>): StatelabConfig
  ```

**Edge cases:**
- Config file has a syntax error — catch, print file path and error message, exit with code 1
- Config file imports from `node_modules` — must work (user might import a shared config)
- Config file does not export default — print: `Config file must use 'export default'`
- Multiple config files exist — use priority order, print which one was picked
- Config has unknown keys — warn but don't fail (forward compatibility)
- `include` glob matches zero files — warn: `No component files found matching your 'include' patterns`

### 1.3 — Vite Dev Server Integration

- [ ] Create Vite config programmatically (not from file):
  - `root`: path to `@statelab/dashboard` built output
  - `server.port`: from CLI or config
  - `server.host`: from CLI or config
  - Merge user's `vite` config overrides
- [ ] Vite plugin `statelab:dashboard`:
  - Serves the dashboard HTML at `/`
  - Serves the component preview iframe HTML at `/__statelab/preview`
  - Injects runtime scripts into the iframe page
- [ ] Vite plugin `statelab:api`:
  - Handles internal API routes under `/__statelab/api/`
  - `GET /__statelab/api/health` — returns `{ status: "ok" }`
  - `GET /__statelab/api/config` — returns resolved config
  - Placeholder routes for future component/scenario APIs
- [ ] HMR works for dashboard code changes during development of StateLab itself

**Edge cases:**
- User's project already has a Vite config — StateLab's server is separate, must not conflict
- User's project runs on same port — port detection handles this
- Vite version mismatch — pin Vite as a direct dependency, don't use user's Vite
- Large `node_modules` — Vite's `server.fs.deny` must not block StateLab's own modules
- WSL / remote container — `--host 0.0.0.0` must work for forwarded ports
- IPv6 vs IPv4 — handle both in URL display

### 1.4 — Dashboard Shell (Empty Layout)

- [ ] Create the dashboard React app in `@statelab/dashboard`:
  - Entry: `src/main.tsx` → renders `<App />`
  - Use React 18 `createRoot`
- [ ] Layout structure (all panels empty, with placeholder text):
  ```
  ┌──────────────────────────────────────────────────┐
  │  Header Bar (logo, project name, settings gear)  │
  ├────────┬──────────────────────┬──────────────────┤
  │        │                      │                  │
  │  Left  │   Center Preview     │   Right Panel    │
  │  Side  │   Area               │   (Scenarios)    │
  │  bar   │                      │                  │
  │        │                      │                  │
  │ (comp  │  "Select a           │   "No scenarios  │
  │  list) │   component"         │    yet"          │
  │        │                      │                  │
  ├────────┴──────────────────────┴──────────────────┤
  │  Bottom Bar (console output, results)            │
  └──────────────────────────────────────────────────┘
  ```
- [ ] All panels are resizable using `react-resizable-panels`
- [ ] Panels can be collapsed (double-click divider or click collapse button)
- [ ] Layout persists to `localStorage` (panel sizes, collapsed state)
- [ ] Keyboard shortcut: `Cmd/Ctrl + B` toggles sidebar
- [ ] Keyboard shortcut: `Cmd/Ctrl + J` toggles bottom panel

**Edge cases:**
- Very narrow viewport (< 600px) — collapse to single-panel mobile layout
- Panel resized to 0 — enforce minimum widths (sidebar: 200px, center: 300px, right: 200px)
- `localStorage` has stale/corrupt data — catch JSON parse errors, reset to defaults
- Multiple tabs open — each tab gets independent layout state (key by tab ID)
- Screen reader — panels must have `aria-label`, resize handles must be keyboard-accessible
- Browser zoom 200% — layout must not break

### 1.5 — Tailwind CSS + Design Tokens

- [ ] Install Tailwind CSS 4 (CSS-first config)
- [ ] Define design tokens:
  ```css
  --sl-bg-primary: ...
  --sl-bg-secondary: ...
  --sl-bg-panel: ...
  --sl-border: ...
  --sl-text-primary: ...
  --sl-text-secondary: ...
  --sl-text-muted: ...
  --sl-accent: ...        /* brand blue */
  --sl-success: ...
  --sl-warning: ...
  --sl-error: ...
  ```
- [ ] Light mode and dark mode token sets
- [ ] Dark mode: respect `prefers-color-scheme`, with manual toggle override
- [ ] Store theme preference in `localStorage`
- [ ] Add theme toggle button in header bar

**Edge cases:**
- User switches OS theme while dashboard is open — must react immediately
- `localStorage` says "dark" but OS says "light" — user override wins
- High contrast mode — tokens should meet WCAG AA (4.5:1 contrast ratio minimum)
- Forced colors mode (Windows) — test that content is visible
- CSS custom properties not supported — not a concern, target modern browsers only

### 1.6 — Header Bar Component

- [ ] StateLab logo (SVG, inline)
- [ ] Project name (detected from user's `package.json` `name` field, or folder name)
- [ ] Theme toggle (sun/moon icons)
- [ ] Settings button (opens settings dialog — stub for now)
- [ ] Connection status indicator (green dot = server connected, red = disconnected)
- [ ] Keyboard shortcut hint: `?` key opens shortcut overlay

**Edge cases:**
- Project has no `package.json` — fallback to directory name
- `package.json` has no `name` — fallback to directory name
- Project name is extremely long — truncate with ellipsis
- Connection lost (server crash) — indicator turns red, show reconnection attempt

---

## Definition of Done

- [ ] `npx statelab dev` starts a dev server from a fresh test project
- [ ] Browser opens to dashboard URL automatically
- [ ] Dashboard shows the 4-panel layout (sidebar, center, right, bottom)
- [ ] All panels resize via drag handles
- [ ] Light/dark mode toggle works
- [ ] `Ctrl+C` shuts down cleanly
- [ ] Port conflict is detected and alternate port is used
- [ ] Config file is loaded if present
- [ ] `statelab --version` prints the correct version
- [ ] CI passes with all new code

---

## Risks

| Risk                                      | Mitigation                                        |
| ----------------------------------------- | ------------------------------------------------- |
| Vite plugin API changes between versions  | Pin Vite version, test on update                  |
| CLI bundling issues (ESM vs CJS)          | Use `tsup` with `format: ["esm"]`, test `npx` path |
| Panel resize library abandonment          | `react-resizable-panels` is actively maintained   |
| Config loading breaks on edge-case TS     | Use `jiti` which handles most TS syntax            |
