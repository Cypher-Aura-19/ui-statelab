# Sprint 12 — Polish, Performance & Beta Release

| Field           | Value                          |
| --------------- | ------------------------------ |
| Sprint          | 12                             |
| Duration        | 2 weeks                        |
| Goal            | Production-quality polish, performance optimization, onboarding experience, documentation, and beta release readiness |
| Status          | [ ] Not Started                |
| Depends On      | All previous sprints (0-11)    |
| Blocks          | Beta Release v0.1.0            |

---

## Objective

This is the final sprint before the public beta release. No major new features — this sprint is entirely about quality:

1. **Performance**: Optimize the dashboard, iframe loading, file scanning, and scenario execution to feel snappy
2. **Onboarding**: Make the first-run experience delightful — clear instructions, example projects, helpful defaults
3. **Error handling**: Polish all error states throughout the dashboard itself (eating our own dogfood)
4. **Documentation**: Complete user-facing docs, API reference, and migration guides
5. **Releases**: Set up the release pipeline, publish to npm, and verify `npx statelab dev` works from scratch

---

## Tech Stack Used This Sprint

| Layer                  | Choice                    | Why                                                  |
| ---------------------- | ------------------------- | ---------------------------------------------------- |
| Bundle Analysis        | `vite-bundle-visualizer` | Identify large dependencies for code splitting       |
| Performance Profiling  | React DevTools Profiler  | Identify render bottlenecks                          |
| Package Publishing     | `changesets` + GitHub Actions | Automated versioning and npm publish          |
| Documentation          | VitePress or Docusaurus | Static site for developer docs                       |
| E2E Testing            | Playwright               | Test the dashboard itself end-to-end                 |
| Error Tracking         | Custom + opt-in Sentry   | Catch issues during beta (opt-in only)               |

---

## Tasks

### 12.1 — Performance Audit & Optimization

- [ ] **Bundle size analysis**:
  - Run `vite-bundle-visualizer` on all packages
  - Identify large dependencies and split into async chunks:
    - `@monaco-editor/react` → lazy load when opening JSON editor
    - `axe-core` → lazy load when running a11y audit
    - `@faker-js/faker` → lazy load when generating edge cases
    - `html-to-image` → lazy load on screenshot capture
  - Target: dashboard initial bundle < 500KB (gzipped)

- [ ] **Iframe loading optimization**:
  - Pre-load the iframe shell (empty body + runtime) on dashboard mount
  - Only swap component content when user selects a component
  - Keep iframe DOM alive when switching between components (avoid re-creating)
  - Target: component switch < 500ms (including Vite HMR update)

- [ ] **Component scanning optimization**:
  - Cache scan results to filesystem (`.statelab/cache/components.json`)
  - Use file modification timestamps to skip unchanged files
  - Parallelize scanning with `p-limit` (max 4 concurrent file parses)
  - Target: scan 1000 files in < 2 seconds (cold), < 200ms (cached)

- [ ] **Dashboard render optimization**:
  - Memoize heavy components: `PropsEditor`, `ScenarioList`, `ConsolePanel`
  - Virtualize: component list (sidebar), console entries, scenario list, a11y violations
  - Use `React.lazy` for: Settings dialog, Screenshot gallery, A11y results
  - Debounce panel resize events (reduce layout recalculations)
  - Target: dashboard maintains 60fps during component preview updates

- [ ] **Memory leak audit**:
  - Check for detached DOM nodes after iframe re-renders
  - Verify `postMessage` listeners are cleaned up on unmount
  - Check Zusand store subscriptions for stale closures
  - Verify WebSocket reconnection doesn't leak event listeners
  - Ensure scenario runners clean up MSW handlers completely
  - Run memory snapshot comparison: before/after 50 component switches

**Edge cases:**
- Low-end machine (4GB RAM, integrated GPU) — reduce default iframe count for compare mode (max 2)
- Large project (10,000+ component files) — warn user, recommend narrowing `include` glob
- Slow network (if dashboard is served remotely) — add loading skeletons for all async sections
- Memory pressure — implement LRU cache for iframe instances, destroy oldest if > 3 instances
- Browser tab throttles background iframes — detect, pause scenarios when tab is inactive

### 12.2 — Onboarding & First-Run Experience

- [ ] **First-run wizard**:
  When `npx statelab dev` is run for the first time in a project (no `statelab/` directory):
  ```
  ╔══════════════════════════════════════════════╗
  ║  🧪 Welcome to StateLab!                     ║
  ║                                              ║
  ║  StateLab helps you test every UI state      ║
  ║  of your React components.                   ║
  ║                                              ║
  ║  Let's get you set up in 3 steps:            ║
  ║                                              ║
  ║  1. 📁 Scanning your project...              ║
  ║  2. 🔍 Detected 24 components               ║
  ║  3. 🎯 Ready to go!                          ║
  ║                                              ║
  ║  Next: Select a component to get started     ║
  ╚══════════════════════════════════════════════╝
  ```

- [ ] **Guided tour** (first-time dashboard open):
  - Overlay tooltips that highlight each panel with explanation
  1. "This is your component sidebar. All detected React components appear here."
  2. "This is the preview area. Click a component to see it live."
  3. "This is the scenario panel. Create test scenarios for your component."
  4. "This is the results panel. See console output, issues, and test results."
  - Tour can be replayed from help menu: `?` → "Take the tour"
  - Tour respects "skip" and "don't show again"

- [ ] **Sample project**:
  - Create a small example project: `npx statelab init --example`
  - Scaffolds a simple React app with:
    - A product listing page
    - An order detail page
    - Pre-built scenarios for both
    - A sample API mock
  - Purpose: developers can immediately see what StateLab does without configuring their own project

- [ ] **Example scenarios on first scan**:
  When StateLab detects components, it asks:
  ```
  Would you like to generate starter scenarios for your components?
  
  StateLab will create basic success, loading, empty, and error scenarios
  for detected API calls in your components. (Uses captured request patterns)
  
  [Generate Starter Scenarios] [Skip]
  ```

- [ ] **Empty state improvements** throughout dashboard:
  - No components found: helpful message with config snippet
  - No scenarios: "Click '+ New' to create your first scenario"
  - No API calls detected: "Your component didn't make any detectable API calls. Add scenarios manually."
  - No console output: placeholder: "Console output from your component will appear here"
  - No a11y results: "Run a scenario to see accessibility results"

**Edge cases:**
- User has `--no-open` flag — tour still available via URL printed in terminal
- User already familiar with StateLab (has existing `statelab/` directory) — skip onboarding, show dashboard directly
- Example project directory already exists — append `-2` or ask to overwrite
- Window is too small for tour tooltips — stack tooltips vertically, not side-by-side
- User is on slow network — example project download may take time; show progress
- Tour tooltip appears over an interactive element — dismiss on click through (allow interaction)

### 12.3 — Comprehensive Error Handling (Dogfooding)

- [ ] **Dashboard error boundaries**:
  - Wrap each major panel in its own ErrorBoundary:
    - Sidebar panel — crash doesn't affect preview
    - Preview iframe — crash shows recovery UI
    - Props editor — crash doesn't affect scenarios
    - Scenario panel — crash doesn't affect props
    - Console/issues — crash doesn't affect main panels
  - Each boundary: "This panel encountered an error. [Reload Panel]"
  - Log dashboard errors to a dedicated in-memory log for debugging

- [ ] **Server error handling**:
  - All API routes have try/catch with structured error responses:
    ```json
    { "error": true, "code": "COMPONENT_NOT_FOUND", "message": "Component with id 'xyz' not found" }
    ```
  - Server crashes display friendly error in terminal:
    ```
    ┌──────────────────────────────────────────┐
    │  ❌ StateLab encountered an error         │
    │                                           │
    │  Error: EACCES: permission denied         │
    │  Path: /home/user/project/statelab/       │
    │                                           │
    │  Suggestions:                             │
    │  • Check directory permissions            │
    │  • Run with '--config' to use a           │
    │    different scenario directory           │
    │  • Report this issue: github.com/statelab │
    └──────────────────────────────────────────┘
    ```
  - Graceful shutdown on SIGINT/SIGTERM (clean up temp files, stop watchers)

- [ ] **Config validation errors**:
  - Invalid config file shows clear, specific error with line number
  - Type mismatches shown with expected vs actual types
  - Unknown config keys show warning but don't crash

- [ ] **Network error handling in dashboard**:
  - WebSocket disconnection — auto-reconnect with exponential backoff (1s, 2s, 4s, 8s, max 30s)
  - API fetch failures — retry once, then show "Connection lost. Reconnecting..."
  - API timeout — show timeout message, offer retry
  - Server dies — detect via heartbeat (every 10s), show "Server disconnected. Run `npx statelab dev` again."

**Edge cases:**
- Error boundary catches an error in the toast notification system — suppress, don't show toast about toast
- Server crashes but dashboard stays open — show persistent red banner, disable save/run buttons
- Config file has BOM character — strip BOM before parsing
- Port detection fails (all ports in range taken) — show "No available ports. Close some applications and try again."
- File watcher crashes (inotify limit) — show actionable fix: `sudo sysctl fs.inotify.max_user_watches=65536`

### 12.4 — Developer Documentation

- [ ] **Main documentation site** (VitePress):
  ```
  statelab.dev/
    ├── index.md           — Overview, quick start
    ├── guide/
    │   ├── installation   — npm install, requirements
    │   ├── quick-start    — 5-minute tutorial
    │   ├── configuration  — statelab.config.ts reference
    │   ├── scenarios      — creating and managing scenarios
    │   ├── providers      — provider wrappers (Router, Theme)
    │   ├── viewports      — responsive testing
    │   ├── a11y          — accessibility checks
    │   ├── edge-cases    — edge case generation
    │   ├── screenshots   — screenshots and visual diff
    │   └── playwright     — Playwright test generation
    ├── api/
    │   ├── cli           — CLI command reference
    │   ├── config        — full config API
    │   └── scenario-schema — scenario file schema
    └── contributing.md    — how to contribute
  ```

- [ ] **README.md** updates:
  - Badge row: build status, npm version, license, downloads
  - Feature list with screenshots
  - Quick start: 3-step setup
  - Link to full documentation
  - Contributing guide link

- [ ] **Video/gif demo**:
  - Terminal recording: `npx statelab dev` → dashboard opens
  - Dashboard demo: select component → create scenario → run → see results
  - Show error state validation: component crashes, StateLab reports it
  - Upload to README (use placeholder for now, but structure it)

- [ ] **API documentation** (typedoc or similar):
  - `@statelab/shared` — all exported types
  - `@statelab/runtime` — `defineScenario`, `defineConfig`
  - Auto-generated from TypeScript source

**Edge cases:**
- Docs can be viewed offline — ship a copy within the `@statelab/cli` package accessible via `npx statelab docs`
- Docs versioning — match docs version to package version (changeset handles this)
- Code examples in docs must be tested — add a test step that validates example code works
- Internationalization — not for beta; English only, structure for future i18n

### 12.5 — npm Publishing & Release Pipeline

- [ ] **Finalize release pipeline**:
  - `.github/workflows/release.yml` — triggered by pushing a tag or merging to `main` with changeset
  - Steps:
    1. Checkout
    2. pnpm install
    3. pnpm build
    4. pnpm test
    5. pnpm changeset version (bump versions)
    6. pnpm build (again, with new versions)
    7. pnpm publish -r (publish all packages)
    8. Create GitHub Release with changelog

- [ ] **Package verification**:
  - Test `npx statelab dev` in a fresh temporary directory
  - Test with: Node 18, 20, 22
  - Test with: pnpm, npm, yarn (document that pnpm is recommended but others work)
  - Test on: Ubuntu (CI), macOS, Windows
  - Smoke test: file a GitHub issue template for release blockers

- [ ] **Changelog generation**:
  - changesets auto-generates changelog from commit messages
  - Categorize: Features, Bug Fixes, Performance, Documentation
  - Add migration notes for breaking changes (aim for none in v0.x)

- [ ] **Branding**:
  - Finalize logo (SVG inline in dashboard)
  - Color scheme finalization
  - `statelab` npm org name check — ensure `@statelab` org is created
  - Domain: `statelab.dev` (or redirect from GitHub Pages)

- [ ] **Beta label**:
  - Dashboard header shows "Beta" badge
  - Console output on start: `StateLab v0.1.0 (beta) — Dashboard ready at...`
  - Bug report template: GitHub issue template with:
    - Version, OS, Node version, package manager
    - Steps to reproduce
    - Expected vs actual behavior
    - Screenshots/recordings

**Edge cases:**
- npm publish fails (package name conflict, auth failure) — add retry, alert via GitHub notification
- Package contains `node_modules` or `.env` files — verify `.npmignore` or `"files"` field in package.json
- Package size limit (npm has 50MB limit) — check bundle size, exclude dev files
- Peer dependency warning (React 18+ required) — add `peerDependencies` with clear error message
- Scoped package `@statelab/cli` requires `npx @statelab/cli` vs `npx statelab` — configure `bin` name correctly

### 12.6 — E2E Tests for the Dashboard Itself

- [ ] **Set up Playwright for StateLab's own dashboard**:
  - Create `packages/dashboard/e2e/` directory
  - Test the dashboard itself (not generated user tests)
  - Use StateLab's own dev server as the test server

- [ ] **Critical path tests**:
  - Dashboard loads and shows all 4 panels
  - Sidebar shows components from a test project
  - Clicking a component renders it in the preview
  - Props editor loads and editing a prop updates the preview
  - Creating a scenario saves it to disk
  - Loading a saved scenario from disk
  - Running a scenario shows intercepted request
  - Viewport selector changes the preview width
  - Theme toggle changes the component preview
  - Console panel shows logs from the component
  - A11y audit runs and shows violations
  - Screenshot capture saves a file

- [ ] **Edge case tests**:
  - Dashboard with 500+ components (virtualized list)
  - Dashboard with corrupt localStorage data
  - Dashboard with no components (empty state)
  - Dashboard with slow API responses (loading states)
  - Dashboard WebSocket disconnection and reconnection
  - Dashboard in mobile viewport (< 600px)
  - Dashboard in dark mode + preview in light mode (mixed themes)

- [ ] **Integration test project**:
  - Create a minimal Next.js project in `test/` directory
  - Include components with: API calls, router usage, theme usage, various prop types
  - Pre-create scenario files
  - Use as the test bed for all E2E tests

**Edge cases:**
- E2E tests are flaky by nature — add retry logic (2 retries), screenshot on failure
- Tests need a running dev server — start in CI before tests, ensure cleanup after
- Tests must work headless (CI) and headed (local debugging)
- Different OS may render dashboard differently — use accessible selectors, not visual snapshots
- iframes in tests — Playwright handles cross-origin iframes; test that preview renders

### 12.7 — Beta Release Checklist

- [ ] All sprints (0-12) complete and passing CI
- [ ] `npx statelab dev` works on a fresh clone of a sample project
- [ ] Dashboard loads in Chrome, Firefox, Edge (latest versions)
- [ ] All dashboard error states show helpful messages
- [ ] Performance targets met (component scan < 2s, switch < 1s, bundle < 500KB)
- [ ] Documentation published at `statelab.dev` (or docs placeholder)
- [ ] README has screenshots and quick start guide
- [ ] npm packages published and installable
- [ ] GitHub repo has: description, topics, license, contributing guide, issue templates
- [ ] Changelog generated for v0.1.0
- [ ] Manual smoke test on: Windows, macOS, Ubuntu
- [ ] Manual smoke test on: Next.js (Pages Router), Next.js (App Router), Vite + React
- [ ] Open beta announcement drafted

---

## Definition of Done

- [ ] Bundle size is optimized and meets targets
- [ ] Component scanning is < 2s for 1000 files
- [ ] Dashboard maintains 60fps during normal use
- [ ] Memory leaks are fixed (verified via DevTools heap snapshots)
- [ ] First-run wizard guides new users through setup
- [ ] Guided tour highlights all dashboard features
- [ ] All dashboard panels have individual error boundaries
- [ ] Server errors show actionable messages
- [ ] WebSocket reconnection works reliably
- [ ] Documentation covers installation, configuration, scenarios, screenshots, a11y
- [ ] npm packages are published and installable via `npx statelab`
- [ ] Release pipeline creates GitHub releases with changelog
- [ ] E2E tests cover the complete critical path
- [ ] Beta label displayed in dashboard and CLI
- [ ] Manual smoke tests pass on all target platforms
- [ ] v0.1.0-beta published and publicly accessible

---

## Risks

| Risk                                          | Mitigation                                        |
| --------------------------------------------- | ------------------------------------------------- |
| Bundle size target too aggressive             | Prioritize lazy-loading; 500KB is aspirational, 800KB is acceptable for beta |
| E2E tests are flaky and waste CI time         | 2 retries, separate CI job for E2E, don't block publishing |
| Documentation is incomplete at launch         | Ship MVP docs, mark "coming soon" for advanced topics |
| npm publish has permission/collision issues    | Reserve `@statelab` org and `statelab` npm name early |
| Cross-platform bugs found during smoke testing | Prioritize fixes, defer minor issues to v0.2.0 |
| Beta feedback overwhelms the team             | Set up GitHub Discussions, label system, response template |