# Sprint 8 — Screenshot Capture & Playwright Test Generation

| Field           | Value                          |
| --------------- | ------------------------------ |
| Sprint          | 8                              |
| Duration        | 2 weeks                        |
| Goal            | StateLab captures screenshots of components in every scenario/viewport/theme combination and generates exportable Playwright tests |
| Status          | [ ] Not Started                |
| Depends On      | Sprint 5 (Viewports), Sprint 6 (Theme), Sprint 7 (Scenario Persistence) |
| Blocks          | Sprint 9                       |

---

## Objective

Two major features ship this sprint:

1. **Screenshot Capture**: One-click and batch screenshot generation for any component, scenario, viewport, and theme combination. Screenshots are saved to the project's `statelab/screenshots/` directory.

2. **Playwright Test Generation**: Every scenario can be exported as a standalone Playwright test file. The test reproduces the scenario steps (mocked API, viewport, props, theme) as a real automated test that can run in CI.

Together, these let developers "pixel-lock" their components and create regression test suites without writing test code.

---

## Tech Stack Used This Sprint

| Layer                  | Choice                    | Why                                                   |
| ---------------------- | ------------------------- | ----------------------------------------------------- |
| Screenshot Capture     | `html-to-image` or `puppeteer` | DOM-to-image in-browser, or server-side with Puppeteer |
| Screenshot Management  | Custom + filesystem       | Save organized screenshots to `statelab/screenshots/` |
| Image Comparison       | `pixelmatch`             | Lightweight pixel-level diff for visual regression    |
| Playwright Generation  | Code templates            | Generate `.spec.ts` files from scenario data          |
| Image Optimization     | `sharp` (optional)        | Resize, compress screenshots                          |
| Batch Processing       | Queue system (custom)     | Sequential batch with progress reporting              |

---

## Tasks

### 8.1 — Screenshot Capture Engine

- [ ] Create `ScreenshotCapture` service in `@statelab/runtime`:
  ```ts
  interface ScreenshotOptions {
    componentId: string
    exportName: string
    props: Record<string, unknown>
    viewport: { width: number; height: number }
    theme: "light" | "dark"
    format: "png" | "jpeg" | "webp"
    quality: number         // 0-100, for lossy formats
    fullPage: boolean       // capture full scrollable content, not just viewport
    background: string | null  // override background color, null = transparent
  }

  interface ScreenshotResult {
    success: boolean
    filePath: string
    width: number
    height: number
    fileSize: number
    error?: string
  }
  ```

- [ ] Approach: In-browser capture (simplest, works with current setup):
  1. Dashboard requests screenshot via `postMessage` to iframe
  2. Iframe runtime uses `html-to-image` (`dom-to-image-more` or `html-to-image`) to capture `#statelab-root`
  3. Iframe sends base64 image data back to dashboard via `postMessage`
  4. Dashboard sends base64 to server: `POST /__statelab/api/screenshots/save`
  5. Server writes image file to `screenshotDir`

- [ ] Alternative (for higher fidelity): Spawn Playwright (Chromium) headless in a child process:
  1. Server starts Playwright on demand
  2. Navigates to `/__statelab/preview?component=X&props=Y&viewport=Z&theme=T`
  3. Takes screenshot with `page.screenshot()`
  4. Saves directly to filesystem
  5. Returns file path to dashboard

- [ ] File naming convention:
  ```
  statelab/screenshots/
    OrdersPage/
      api-error/
        desktop-light.png
        desktop-dark.png
        mobile-light.png
        tablet-light.png
      empty-state/
        desktop-light.png
      loading/
        desktop-light.png
  ```

**Edge cases:**
- Component contains cross-origin images (CORS) — `html-to-image` may fail; recommend Playwright approach
- Component uses `canvas` or WebGL — canvas may render blank; Playwright approach handles these correctly
- Component is highly animated — wait for animations to settle (configurable: `animationWait: 2000ms`)
- Component renders different content based on time/date — screenshots may not be reproducible
- Viewport is very tall (> 10000px) — `fullPage` capture may produce large images, warn
- Viewport is very wide (> 4000px) — same, warn
- Disk space low — check before capture, warn if < 500MB free
- Component fails to render during capture — use last successful render, mark as degraded
- `postMessage` data size limit (some browsers limit to 10MB) — chunk base64 data or use Playwright approach
- Dark mode screenshot with transparent background — use appropriate background color

### 8.2 — One-Click Screenshot Button

- [ ] Add screenshot button to the toolbar above the preview:
  ```
  [📱320] [📱375] [💻1440] [🌙 Dark] [📸 Screenshot ▼]
  ```
- [ ] Click → takes screenshot of current viewport + theme + component instantly
- [ ] Dropdown options:
  - "Take Screenshot" — captures current view
  - "Capture All Viewports" — takes screenshots at every default viewport
  - "Capture All Themes" — takes in light and dark
  - "Capture All" — combinations of all viewports × all themes
  - "Capture Full Page" — scrolls to capture entire component height

- [ ] After capture:
  - Success toast: "Screenshot saved to statelab/screenshots/OrdersPage/api-error/desktop-light.png"
  - Link to: "Open File" (opens file in OS) and "Copy Path"
  - Small thumbnail preview in the toast

- [ ] Screenshot history panel (new tab in bottom panel alongside Console / Issues):
  ```
  ┌─────────────────────────────────────────────┐
  │ Screenshots (12)                            │
  ├─────────────────────────────────────────────┤
  │ ┌──────────┐ ┌──────────┐ ┌──────────┐     │
  │ │ 📸      │ │ 📸      │ │ 📸      │     │
  │ │ Orders  │ │ Orders  │ │ Orders  │     │
  │ │ Desktop │ │ Mobile  │ │ Tablet  │     │
  │ │ Light   │ │ Dark    │ │ Light   │     │
  │ │ 2:01pm  │ │ 2:01pm  │ │ 2:02pm  │     │
  │ └──────────┘ └──────────┘ └──────────┘     │
  │                                             │
  │ [Compare Selected] [Delete All] [Export]    │
  └─────────────────────────────────────────────┘
  ```

**Edge cases:**
- "Capture All" for 7 viewports × 2 themes = 14 screenshots — show progress bar: "Capturing (3/14)..."
- Component takes longer than 10 seconds to render for a capture — timeout, skip, report failure
- User navigates away while batch is running — continue in background, show notification on completion
- Screenshot directory doesn't exist — create on first capture
- Existing screenshot with same name — overwrite with warning: "Overwriting existing screenshot"
- Duplicate captures within 5 seconds — debounce to prevent accidental double-click

### 8.3 — Screenshot Management UI

- [ ] Screenshot manager accessible from header bar (📸 icon) or bottom panel tab
- [ ] Full gallery view:
  ```
  ┌──────────────────────────────────────────────────────────────┐
  │ Screenshot Gallery                   [Filter ▼] [Search...]  │
  ├──────────────────────────────────────────────────────────────┤
  │                                                              │
  │ ┌────────────┐ ┌────────────┐ ┌────────────┐ ┌────────────┐│
  │ │            │ │            │ │            │ │            ││
  │ │ OrdersPage │ │ OrdersPage │ │ Profile    │ │ Profile    ││
  │ │ Error      │ │ Empty      │ │ Desktop    │ │ Mobile     ││
  │ │ Desktop L  │ │ Mobile D   │ │ Light      │ │ Dark       ││
  │ │ 256KB      │ │ 180KB      │ │ 312KB      │ │ 298KB      ││
  │ │ [View] [X] │ │ [View] [X] │ │ [View] [X] │ │ [View] [X] ││
  │ └────────────┘ └────────────┘ └────────────┘ └────────────┘│
  │                                                              │
  │ [Select All] [Delete Selected] [Compare 2] [Export PDF]     │
  └──────────────────────────────────────────────────────────────┘
  ```
- [ ] Click thumbnail → full-size preview in a lightbox/modal
- [ ] Filter by: component, scenario, viewport, theme, date range
- [ ] View image details: file path, dimensions, file size, capture time, scenario context
- [ ] "Re-capture" button — re-takes screenshot with same settings (useful after component changes)
- [ ] Delete confirmation: "Delete 3 screenshots? This cannot be undone."

**Edge cases:**
- 1000+ screenshots — virtualize grid, lazy-load thumbnails
- Screenshot file deleted externally — scan directory on gallery open, remove missing entries
- Image file corrupted — show broken image placeholder with "Corrupted — recapture" button
- Large thumbnail grid on slow network — use cached thumbnails, generate smaller preview sizes

### 8.4 — Visual Comparison (Before/After)

- [ ] Side-by-side comparison tool:
  ```
  ┌──────────────────────────────────────────────────────────┐
  │ Compare Screenshots                [Diff Mode ▼]         │
  ├──────────────┬──────────────┬────────────────────────────┤
  │   Before     │    After     │          Diff              │
  │              │              │                            │
  │  OrdersPage  │  OrdersPage  │  ████████████              │
  │  Error State │  Error State │  ████████████              │
  │  v1.0        │  v2.0        │  Changed pixels: 142      │
  │              │              │  Difference: 0.3%          │
  └──────────────┴──────────────┴────────────────────────────┘
  ```
- [ ] Diff rendering with `pixelmatch`:
  1. Load two images into canvases
  2. Generate diff image (changed pixels highlighted in red/magenta)
  3. Show stats: total changed pixels, percentage change
  4. Slider overlay: swipe left/right to reveal before/after
- [ ] Select two screenshots from gallery → "Compare Selected" button
- [ ] Comparison presets:
  - Same component, same viewport, different dates (regression)
  - Same component, different viewports (responsive comparison)
  - Same component, different themes (light vs dark)
- [ ] Auto-comparison: after capturing, compare with previous capture of same signature and show diff

**Edge cases:**
- Images are different dimensions — resize larger to match smaller, show warning
- Intentional layout changes (redesign) — high diff % is expected, offer to reset baseline
- Non-deterministic content (animations, random data) — diff will show false positives; offer "tolerance" slider
- Large images (4K screenshots) — downsample for diff display, use full resolution for export
- Anti-aliasing differences — slight pixel differences are normal; tolerance setting (1-5%) helps
- Font rendering differences across OS — cross-platform diffs will show text rendering differences

### 8.5 — Playwright Test Generation

- [ ] Create test generator in `@statelab/runtime`:
  ```ts
  interface GeneratedTest {
    filePath: string
    content: string
    scenario: string
    componentId: string
  }

  function generatePlaywrightTest(scenario: Scenario, screenshotResults?: ScreenshotResult[]): string {
    // Returns complete Playwright test file content as string
  }
  ```

- [ ] Test file template:
  ```ts
  // statelab/tests/OrdersPage/api-error.spec.ts
  import { test, expect } from '@playwright/test'

  test.describe('OrdersPage - API Error', () => {
    test('should show error message on 500 and recover on retry', async ({ page }) => {
      // 1. Intercept API route
      await page.route('**/api/orders', async (route) => {
        if (route.request().method() !== 'GET') {
          await route.continue()
          return
        }
        // First call: 500 error
        if (!globalThis._ordersRetried) {
          globalThis._ordersRetried = true
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Internal server error' }),
          })
        } else {
          // Retry: 200 success
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify([{ id: 1, name: 'Sample Order' }]),
          })
        }
      })

      // 2. Set viewport
      await page.setViewportSize({ width: 320, height: 568 })

      // 3. Set theme (if applicable)
      await page.emulateMedia({ colorScheme: 'light' })

      // 4. Navigate to component
      await page.goto('/orders')

      // 5. Wait for error UI
      await expect(page.getByText('Something went wrong')).toBeVisible()

      // 6. Wait for retry button and click
      await expect(page.getByRole('button', { name: /retry/i })).toBeVisible()
      await page.getByRole('button', { name: /retry/i }).click()

      // 7. Wait for success data
      await expect(page.getByText('Sample Order')).toBeVisible()

      // 8. Take screenshot
      await page.screenshot({ path: 'statelab/screenshots/OrdersPage/api-error/desktop-light.png' })
    })
  })
  ```

- [ ] Export options from scenario editor:
  - "Export as Playwright Test" — generates and downloads `.spec.ts` file
  - "Save to Project" — saves to `statelab/tests/` directory
  - "Copy to Clipboard" — copies test code
- [ ] Generated test covers:
  - Route interception matching each scenario step
  - Viewport setting
  - Theme/color scheme setting
  - Mock API response sequence
  - Props injection (if component reads from URL or props)
  - Screenshot capture step
  - Basic assertions (status badges visible, error messages present)
- [ ] Test file naming: `<scenario-name>.spec.ts` in `statelab/tests/<ComponentName>/`
- [ ] "Batch Export" — export all scenarios for a component as a test suite:
  ```
  statelab/tests/
    OrdersPage/
      api-error.spec.ts
      empty-state.spec.ts
      loading-state.spec.ts
      success.spec.ts
  ```
- [ ] Add `// @ts-check` and JSDoc type references for editor autocomplete in generated tests
- [ ] Generated tests import from `@statelab/playwright-utils` (helper library) if available

**Edge cases:**
- Scenario has delay steps — add `await page.waitForTimeout(delay)` in generated test
- Scenario has sequence steps — generate retry logic or call-count tracking (like the `globalThis._ordersRetried` pattern above)
- Component uses GraphQL — generate GraphQL-specific route interception
- Component uses external CDN images in mock response — either mock image responses or use placeholder URLs
- Viewport is "Full Width" — omit `setViewportSize` call, let test use default
- Scenario has no mocked requests — test just renders, takes screenshot
- User has custom Playwright configuration — detect `playwright.config.ts`, adapt generated test imports
- Test file already exists — append `-2` suffix or show overwrite dialog
- Component path is unknown outside of StateLab context — test may need app routing setup; add configurable `baseUrl` and `goto` path

### 8.6 — Playwright Config Stub

- [ ] Optionally scaffold a `playwright.config.ts` for the user's project:
  ```ts
  import { defineConfig } from '@playwright/test'

  export default defineConfig({
    testDir: './statelab/tests',
    snapshotDir: './statelab/screenshots',
    timeout: 30000,
    use: {
      baseURL: 'http://localhost:3000', // user's app URL
    },
  })
  ```
- [ ] Add as optional step: "Would you like to install Playwright and create a config? [Yes] [No]"
- [ ] If user says yes, run `npx playwright install chromium` (or detect their preferred package manager)
- [ ] Add `"test:visual": "playwright test"` script to user's `package.json` (optional)

**Edge cases:**
- User already has Playwright configured — detect existing `playwright.config.ts`, don't overwrite
- User has Playwright but different config location — detect `playwright.config.js`, `playwright.config.mjs`
- User doesn't want Playwright — all screenshot and test export features work without it
- `npx playwright install` fails — show manual install instructions

### 8.7 — Batch Capture & Export

- [ ] "Capture All Scenarios" button:
  1. For the selected component, iterate all saved scenarios
  2. For each scenario, iterate all viewport presets
  3. For each viewport, iterate both themes (optional)
  4. Capture screenshot for each combination
  5. Generate aggregated Playwright test file
  6. Show progress: "Capturing OrdersPage — 3 scenarios × 4 viewports × 2 themes = 24 captures"
  7. Time estimate and progress bar

- [ ] Progress UI:
  ```
  ┌──────────────────────────────────────────┐
  │ 📸 Batch Capture — OrdersPage            │
  │                                          │
  │ ████████████░░░░░░░░░░░░░░░░░  42%       │
  │                                          │
  │ Current: API Error / Dark / Mobile 320   │
  │ Completed: 10/24                         │
  │ Failed: 1 (skip)                         │
  │ Elapsed: 45s • Est. remaining: 62s       │
  │                                          │
  │ [⏹ Stop] [⏸ Pause]                      │
  └──────────────────────────────────────────┘
  ```
- [ ] "Export All Scenarios as Playwright Tests" — generates test suite for all scenarios
- [ ] After batch completes:
  - "Screenshots saved to statelab/screenshots/OrdersPage/"
  - "Tests saved to statelab/tests/OrdersPage/"
  - "Open folder" button
  - Summary: 24 screenshots, 5 tests, 1 skipped (error scenario timed out)

**Edge cases:**
- Batch takes > 5 minutes — continue in background, notify when complete
- One capture in batch fails (component crash) — skip, continue with rest, report in summary
- User stops batch mid-way — save partial results, mark as incomplete
- Pause/resume — pause after current capture completes, resume from next
- Browser/tab closed during batch — server-side batch continues if using Playwright approach
- Memory pressure during large batch — run captures sequentially, not parallel

---

## Definition of Done

- [ ] Single screenshot capture works from the toolbar button
- [ ] Batch screenshot capture works for all viewports/themes
- [ ] Screenshots are saved to `statelab/screenshots/` with correct naming
- [ ] Screenshot gallery shows all captures with thumbnails
- [ ] Side-by-side screenshot comparison with pixel diff works
- [ ] Playwright test export generates a valid `.spec.ts` file
- [ ] Generated Playwright test reproduces the scenario steps correctly
- [ ] Batch export generates test suite for all scenarios
- [ ] "Capture All" shows progress with current/estimated times
- [ ] Playwright config scaffold is optional and detects existing config
- [ ] Screenshots can be viewed, filtered, and deleted from the gallery
- [ ] CI passes with all new tests

---

## Risks

| Risk                                          | Mitigation                                        |
| --------------------------------------------- | ------------------------------------------------- |
| `html-to-image` fails on complex components   | Fall back to Playwright-based capture             |
| Playwright binary is large (300MB+)           | Only install when user opts in, document size     |
| Generated Playwright tests are brittle        | Use flexible selectors, add timeout configs       |
| Screenshot storage grows unbounded            | Show storage usage, offer cleanup tools           |
| Visual diffs show noise instead of real changes | Configurable tolerance, smart baseline management |
| Cross-platform font differences skew diffs    | Use Playwright's system font configuration        |