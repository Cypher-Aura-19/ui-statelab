# Sprint 11 — Console Monitoring, Crash Detection & Error State Validation

| Field           | Value                          |
| --------------- | ------------------------------ |
| Sprint          | 11                             |
| Duration        | 2 weeks                        |
| Goal            | StateLab automatically validates that components handle error states correctly — detecting crashes, blank screens, missing error UIs, and incomplete error handling |
| Status          | [ ] Not Started                |
| Depends On      | Sprint 4 (API Interception), Sprint 10 (Edge Cases) |
| Blocks          | Sprint 12                      |

---

## Objective

This sprint turns StateLab from a passive preview tool into an active **validation engine**. Instead of just showing what happens when an API returns a 500 error, StateLab now tells the developer *whether their component correctly handled it*. It detects:

1. **Crashes**: Did the component throw an uncaught error?
2. **Blank states**: Did the component render nothing at all (blank white screen)?
3. **Missing error UI**: Did the component fail to show an error message to the user?
4. **Missing recovery**: Did the component fail to provide a retry/refresh mechanism?
5. **Console pollution**: Did the component log warnings or errors during normal operation?
6. **Performance regressions**: Did the component become dramatically slower?

These validations run automatically whenever a scenario is executed, and the results appear as pass/fail indicators in the scenario list and Issues panel.

---

## Tech Stack Used This Sprint

| Layer                    | Choice                    | Why                                                  |
| ------------------------ | ------------------------- | ---------------------------------------------------- |
| Blank Screen Detection   | DOM inspection            | Check if meaningful content rendered                 |
| Crash Detection          | ErrorBoundary (extended) + window events | Catch all error types               |
| Error State Validation   | Semantic analysis         | Check for error-related text and ARIA roles          |
| Retry Detection          | DOM analysis              | Check for "retry", "try again", refresh UI           |
| Network Error Simulation | MSW abort/error responses | Simulate network failures from Sprint 4              |
| Performance Monitoring   | `PerformanceObserver`     | Track render times, layout thrash                    |
| State Machine            | Simple state definitions  | Define what "handled" means per scenario type        |

---

## Tasks

### 11.1 — Enhanced Console Monitoring

- [ ] Extend the iframe console interception from Sprint 2 with structured logging:
  ```ts
  interface ConsoleEntry {
    id: string
    level: "log" | "info" | "warn" | "error" | "debug" | "trace"
    message: string
    stack?: string
    timestamp: number
    source: "component" | "library" | "state-lab" | "framework"
    category?: "react" | "network" | "rendering" | "user-action" | "lifecycle"
    count: number  // how many times this exact message was repeated
  }
  ```

- [ ] Smart grouping of repeated messages:
  - Same message within 5 seconds → increment count, don't add new entry
  - Same stack trace but different message → group as related
  - React warnings (`Warning: Each child...`) → group by component name
  - Show: `Warning: Each child in a list should have a unique "key" prop (×15)`

- [ ] Console analysis and hints:
  - `"Warning: Each child in a list should have a unique \"key\" prop"` → hint: "Add `key` prop to mapped elements"
  - `"Cannot read property 'map' of undefined"` → hint: "API returned undefined. Check if response.data exists before mapping."
  - `"Warning: Cannot update a component while rendering"` → hint: "Avoid setting state during render. Use useEffect for side effects."
  - React minified errors → hint: "Add `?p=production_code` to see the full error message"
  - PropTypes warnings → hint with the specific prop that failed validation

- [ ] Console health score:
  - 0 errors/warnings → 🟢 Clean
  - 1-5 warnings → 🟡 Fair
  - 5+ warnings or any errors → 🔴 Poor
  - Shown as a badge next to the Console tab: `Console 🟡 3`

**Edge cases:**
- Console output from StateLab's own runtime code — filter out, tag as `"state-lab"` source
- Console log from third-party libraries (MUI, React Query) — tag as `"library"` source, still show but allow filtering
- Dev-only warnings (React StrictMode double-render) — detect and note "This only appears in development"
- High-frequency logs (animation frames, mouse events) — throttle to 10 entries/second per source
- Console.clear() called by component — respect it visually but note "Console was cleared by the component"
- Console output contains sensitive data (user email, API keys) — automatically mask potential PII: `user@***.com`
- Binary data in console.log — show `[Binary: 1024 bytes]` instead of raw content

### 11.2 — Blank Screen & Crash Detection

- [ ] After each render (initial, after props change, after scenario step), run blank screen check:
  ```ts
  interface RenderHealthCheck {
    status: "healthy" | "blank" | "crashed" | "degraded"
    contentPixels: number          // total non-empty pixels
    textContentLength: number      // total text characters
    focusableElements: number      // interactive elements
    meaningfulContent: boolean     // has actual UI, not just empty divs
    errorBoundaryActive: boolean   // is the error boundary showing?
    renderTime: number             // ms until render completed
  }
  ```

- [ ] Blank screen criteria (all must be false for "healthy"):
  - `#statelab-root` is empty or has only whitespace text
  - DOM has fewer than 3 meaningful elements (exclude script, style, meta)
  - No text content longer than 10 characters
  - No focusable elements (buttons, links, inputs)
  - The only visible element is a spinner/loader that's been visible for > 10 seconds
  - Total rendered pixel area < 5% of viewport (near-empty screen)

- [ ] Crash criteria:
  - Error boundary is showing (detected by `data-state-lab-error` attribute)
  - Global `window.onerror` was triggered
  - Unhandled promise rejection was detected
  - React render threw and was caught by our boundary

- [ ] Automatic behavior on crash:
  1. Capture error message and stack trace
  2. Take a screenshot
  3. Report to dashboard with error details
  4. Offer "Retry mount" button
  5. Log as failed scenario step

- [ ] Dashboard reporting:
  ```
  Component Status: 🔴 Crashed
  ┌──────────────────────────────────────────────┐
  │ Error: TypeError: Cannot read properties of   │
  │        undefined (reading 'map')              │
  │                                               │
  │ Stack:                                        │
  │   at OrderList (OrdersPage.tsx:42)            │
  │   at renderWithHooks (react-dom:...)          │
  │                                               │
  │ Scenario: "Empty Response"                    │
  │ Step: Mock GET /api/orders → 200 []           │
  │                                               │
  │ [Retry Mount] [View Full Stack] [Open in VS Code]
  └──────────────────────────────────────────────┘
  ```

**Edge cases:**
- Component is intentionally empty (e.g., a spacer component) — developer can mark as "intentionally blank"
- Component is an image that loads slowly — wait up to 5 seconds before declaring blank
- Component uses Suspense + loading fallback — detect if we're stuck on Suspense fallback
- Component renders a single word — "Loading..." is meaningful content, don't flag as blank
- Component renders a canvas only — check canvas pixel content, can't rely on text
- Component crashes in an infinite loop — detect via render count > 100 in 2 seconds, kill iframe
- Component is a modal that doesn't render until triggered — show "Component may require user interaction to render"
- Crash on mount but works on retry — log as "Intermittent crash — possible race condition"

### 11.3 — Error State Validation

- [ ] Define what "properly handling an error" means per scenario type:

  **Error Scenario (4xx/5xx response):**
  ```ts
  const ERROR_HANDLING_CHECKS = {
    showsErrorMessage: {
      description: "Component shows a visible error message to the user",
      check: (): boolean => {
        // Check for error-related text content
        const errorTexts = ["error", "sorry", "unable to", "try again", "something went wrong",
                            "failed", "oops", "not available", "problem"]
        const bodyText = document.body.textContent?.toLowerCase() ?? ""
        const hasErrorText = errorTexts.some(t => bodyText.includes(t))
        
        // Check for role="alert" elements
        const hasAlertRole = document.querySelectorAll('[role="alert"]').length > 0
        
        // Check for aria-live regions with error content
        const hasLiveRegion = document.querySelectorAll('[aria-live]').length > 0
        
        return hasErrorText || hasAlertRole || hasLiveRegion
      }
    },
    showsErrorIcon: {
      description: "Component shows an error icon or visual indicator",
      check: (): boolean => {
        // Check for common error icons by class/data attribute
        // Or check for red-colored elements (heuristic)
        const redElements = document.querySelectorAll('*')
        // ... check computed styles for red-ish colors
        return false  // heuristic-based, may need refinement
      }
    },
    hasRetryButton: {
      description: "Component provides a way to retry or recover",
      check: (): boolean => {
        const retryTexts = ["retry", "try again", "refresh", "reload", "reconnect"]
        const buttons = Array.from(document.querySelectorAll('button, a[role="button"], [role="button"]'))
        const hasRetry = buttons.some(btn => {
          const text = btn.textContent?.toLowerCase() ?? ""
          return retryTexts.some(t => text.includes(t))
        })
        return hasRetry
      }
    },
    noCrash: {
      description: "Component does not crash (no blank screen, no runtime errors)",
      check: (): boolean => {
        return !isBlankScreen() && !hasCrashed()
      }
    }
  }
  ```

  **Empty Scenario (empty array/null):**
  ```ts
  const EMPTY_HANDLING_CHECKS = {
    showsEmptyMessage: {
      description: "Component shows an empty/placeholder message",
      check: (): boolean => {
        const emptyTexts = ["no ", "empty", "none yet", "nothing", "0 ", "zero", "no results"]
        const bodyText = document.body.textContent?.toLowerCase() ?? ""
        return emptyTexts.some(t => bodyText.includes(t))
      }
    },
    showsEmptyImage: {
      description: "Component shows an empty state illustration",
      // Check for placeholder images or SVG illustrations
    },
    noCrash: {
      description: "Component does not crash with empty data",
      check: (): boolean => !isBlankScreen() && !hasCrashed()
    },
    noConsoleErrors: {
      description: "Component doesn't log errors for empty data",
      check: (): boolean => getConsoleErrors().length === 0
    }
  }
  ```

  **Loading Scenario (delayed response):**
  ```ts
  const LOADING_HANDLING_CHECKS = {
    showsLoadingIndicator: {
      description: "Component shows a loading indicator",
      check: (): boolean => {
        // Check for spinners, skeleton screens, loading text
        const loadingTexts = ["loading", "please wait", "fetching", "loading..."]
        const bodyText = document.body.textContent?.toLowerCase() ?? ""
        const hasSpinner = document.querySelectorAll('[role="status"]').length > 0
        const hasSkeleton = document.querySelectorAll('[class*="skeleton"], [class*="Skeleton"]').length > 0
        return loadingTexts.some(t => bodyText.includes(t)) || hasSpinner || hasSkeleton
      }
    },
    showsActualContentAfterLoading: {
      description: "Content appears after loading completes",
      check: (): boolean => {
        // After delay + response, check that real content rendered
        return hasMeaningfulContent() && !isBlankScreen()
      }
    }
  }
  ```

- [ ] After each scenario run, compute validation results:
  ```ts
  interface ValidationReport {
    scenarioId: string
    scenarioName: string
    checks: {
      [checkName: string]: {
        passed: boolean
        description: string
        details?: string
        severity: "error" | "warning" | "info"
      }
    }
    overall: "pass" | "warning" | "fail"
    timestamp: number
  }
  ```

- [ ] Dashboard shows validation results:
  ```
  ┌──────────────────────────────────────────────┐
  │ Scenario: Orders API Error     Status: ⚠     │
  ├──────────────────────────────────────────────┤
  │ ✅ Shows error message                       │
  │    ✓ Found "Something went wrong" in page    │
  │                                              │
  │ ❌ Shows retry button                         │
  │    ✗ No button with text "Retry" or          │
  │      "Try Again" found                       │
  │    → Consider adding a retry button for      │
  │      better UX                                │
  │                                              │
  │ ℹ No crash                                   │
  │    ✓ Component rendered without crashing     │
  │                                              │
  │ ℹ Console errors                             │
  │    ⚠ 1 console warning: "Failed to load      │
  │      image: https://..."                     │
  └──────────────────────────────────────────────┘
  ```

- [ ] Overall scenario status shown in scenario list:
  - ✅ Pass — all checks pass
  - ⚠ Warning — non-critical checks fail (missing empty illustration, soft warnings)
  - ❌ Fail — critical checks fail (crash, blank screen, no error message)
  - ⏳ Pending — scenario hasn't been run yet

**Edge cases:**
- Component uses a toast notification for errors (disappears after 3 seconds) — run checks immediately after error response, not later
- Component shows error in a modal — modal may not be visible; tab index can find it
- Component uses an external notification system (Sentry, etc.) — our checks run inside the iframe, can't detect third-party toasts
- Component handles errors by redirecting — detect `window.location` change attempt, note "Component tries to redirect"
- Component handles errors silently (logs but shows nothing) — flag as "Error was not communicated to user"
- Error message is in an image (not text) — `textContent` check misses it; note as limitation
- Retry button is a link, not a `<button>` element — check for `<a>` with retry text too
- Empty state shows a "Create first item" call-to-action — that counts as proper empty handling
- Component has skeleton loading → real content flash — skeleton detection counts as loading indicator
- Validation for one scenario takes > 5 seconds — timeout, report as incomplete

### 11.4 — Error State Report Card

- [ ] Per-component report card summarizing all scenario results:
  ```
  ┌────────────────────────────────────────────────────────┐
  │ OrdersPage — Error State Report Card           Updated │
  ├────────────────────────────────────────────────────────┤
  │                                                        │
  │ Overall: ⚠ 2 of 4 error states need attention        │
  │                                                        │
  │ ┌─────────────┬────────┬────────┬──────┬─────────────┐│
  │ │ Scenario    │ Error  │ Retry  │ Crash│ Overall     ││
  │ ├─────────────┼────────┼────────┼──────┼─────────────┤│
  │ │ Server Error │ ✓ msg │ ✗ btn │ ✓    │ ⚠ Needs work││
  │ │ Empty      │ ✓ msg │ ✓ btn │ ✓    │ ✅ Good     ││
  │ │ Loading    │ ✓ spin│ N/A    │ ✓    │ ✅ Good     ││
  │ │ Unauthorized│ ✗ msg │ ✗ btn │ ❌   │ ❌ Broken  ││
  │ └─────────────┴────────┴────────┴──────┴─────────────┘│
  │                                                        │
  │ 🥇 Best: Loading State — all checks pass              │
  │ 🥉 Worst: Unauthorized — component crashes            │
  │                                                        │
  │ [Run All Scenarios] [Export Report]                    │
  └────────────────────────────────────────────────────────┘
  ```

- [ ] Export report formats: Markdown, JSON, HTML (with embedded screenshots)
- [ ] CI-ready output: JSON report that can be consumed by CI pipelines
  ```json
  {
    "component": "OrdersPage",
    "overall": "warning",
    "scenarios": [
      { "name": "Server Error", "status": "warning", "failures": ["retry-button"] }
    ],
    "summary": "2 of 4 scenarios pass all checks"
  }
  ```

- [ ] Trending: track report cards over time (in memory, per session) — "This scenario went from ✅ to ❌ after your last prop change"

**Edge cases:**
- Component has no scenarios — report card is empty, prompt: "Create your first scenario to see the report card"
- Component has 20+ scenarios — report card shows top 5 per category, link to full list
- Report card data is stale (scenarios were edited since last run) — show "Results may be outdated. Re-run scenarios."
- All scenarios pass — show celebration state: "All error states are properly handled! 🎉"

### 11.5 — Automatic Regression Detection

- [ ] When a component is re-rendered (after file change, prop change), check for regressions:
  - Compare current render health vs. previous run
  - Detect new console errors that weren't there before
  - Detect new blank screen or crash
  - Detect performance degradation (render time increased by > 50%)
  - Show alert: "⚠️ Regression detected in UserProfile: New console error: 'Warning: ...'"

- [ ] Per-session regression history (in-memory):
  ```ts
  interface RegressionEntry {
    timestamp: number
    componentId: string
    type: "console-error" | "crash" | "blank-screen" | "performance"
    previousValue: unknown
    currentValue: unknown
    dismissed: boolean
  }
  ```

- [ ] Regression notification in dashboard header:
  ```
  ┌──────────────────────────────────────────┐
  │ ⚠ Regressions detected (3)              │
  ├──────────────────────────────────────────┤
  │ • UserProfile — New console error (1)   │
  │ • OrdersPage — Render time 2.1s (was    │
  │   1.0s)                                  │
  │ • LoginForm — Blank screen on error      │
  │                                          │
  │ [View Details] [Dismiss All]             │
  └──────────────────────────────────────────┘
  ```

**Edge cases:**
- First render has no previous data to compare — skip regression check, build baseline
- Component was intentionally changed (developer knows it's different) — "I know" dismiss for each regression
- Regression appears and then disappears on next render — mark as "intermittent", lower priority
- Performance regression due to local machine throttling (not code change) — hard to distinguish; show trend, not single data point
- Regression appears in every component (framework-level breaking change) — suggest checking dependencies

### 11.6 — Performance Monitoring

- [ ] Track render performance metrics:
  ```ts
  interface RenderMetrics {
    // Timing
    mountTime: number          // time from start to first paint
    renderTime: number         // time for full render (including async effects)
    totalTime: number          // total time until "rendered" signal sent
    
    // React-specific
    commitCount: number        // how many React commits
    effectDuration: number     // total time in useEffect callbacks
    
    // Layout
    layoutShiftScore: number   // Cumulative Layout Shift (CLS)
    largestContentfulPaint: number  // LCP
    domNodes: number           // total DOM nodes after render
    domDepth: number           // max DOM depth
  }
  ```

- [ ] Performance dashboard in bottom panel:
  ```
  ┌──────────────────────────────────────────────┐
  │ Performance                     [Baseline ▼] │
  ├──────────────────────────────────────────────┤
  │                                              │
  │ Render Time          ████████░░ 820ms        │
  │                      Baseline: 350ms (+134%) │
  │                                              │
  │ DOM Nodes            ████░░░░░░ 240          │
  │                      Baseline: 180            │
  │                                              │
  │ Layout Shifts        0.02 (Good)             │
  │                      No layout instability   │
  │                                              │
  │ Largest Contentful   ██░░░░░░░░ 1.2s         │
  │ Paint                                         │
  │                                              │
  │ [Slowest renders] [Optimization suggestions] │
  └──────────────────────────────────────────────┘
  ```

- [ ] Auto-detect performance anti-patterns:
  - Component renders > 50ms → potential optimization candidate
  - Component has > 500 DOM nodes → may benefit from virtualization
  - Component renders > 3 times on mount → unnecessary re-renders
  - Component has > 10 effects → may benefit from consolidation
  - Layout shift > 0.1 → needs stable layout dimensions

**Edge cases:**
- First render is always slower (cold cache) — discard first measurement, use second+
- Component is naturally heavy (data grid, chart) — set performance expectations per component type
- User's machine is slow — performance numbers are relative, note "Measured on your machine"
- Virtual scrolling components may have few DOM nodes — that's the point; don't flag as too few

### 11.7 — Scenario Validation Status Icons

- [ ] Update scenario list with validation status icons:
  ```
  📋 Scenarios for OrdersPage
    ✅ Success          (✓ All checks pass)
    ⏳ Loading          (✓ All checks pass)
    📭 Empty            (⚠ Missing empty illustration)
    🔴 API Error        (❌ No retry button)
    🔒 Unauthorized     (❌ Component crashes)
    🔄 Retry Flow       (⏳ Not yet run)
  ```

- [ ] Color-coded border/badge on the component preview when running:
  - Green border = all scenarios pass
  - Yellow border = some scenarios need attention
  - Red border = critical failures detected
  - Gray border = no scenarios run yet

- [ ] "Fix the highest priority issue" button → opens the first failing scenario in the editor with relevant guidance

**Edge cases:**
- Scenario passes in one viewport but fails in another — show split status: "✅ Desktop • ❌ Mobile"
- Scenario passes with one prop set but fails with another — show prop-dependent status
- Status is based on last run; if component changed, status is stale — show "Stale — re-run" indicator

---

## Definition of Done

- [ ] Console panel intelligently groups repeated messages and provides fix hints
- [ ] Blank screen detection works: component showing nothing meaningful is flagged
- [ ] Crash detection catches runtime errors, unhandled rejections, and infinite renders
- [ ] Error state validation checks for: error message, retry button, no crash
- [ ] Empty state validation checks for: empty message/illustration, no crash
- [ ] Loading state validation checks for: loading indicator, content after load
- [ ] Validation results are shown per scenario in the dashboard
- [ ] Report card shows per-component summary of all scenario validations
- [ ] Regression detection alerts on new console errors, crashes, or performance drops
- [ ] Performance monitoring tracks render time, DOM size, layout shifts
- [ ] Status icons show scenario validation state at a glance
- [ ] Export report generates CI-consumable JSON
- [ ] CI passes with all new tests

---

## Risks

| Risk                                          | Mitigation                                        |
| --------------------------------------------- | ------------------------------------------------- |
| Error state detection is heuristic-based      | Allow developers to manually mark checks as "accurate" or "false positive" |
| Performance metrics vary across machines      | Track relative change per-component, not absolute vals |
| Regressions are noisy on actively-developed code | Allow "acknowledge" dismissal per regression     |
| Some components legitimately don't need error UIs | Allow per-component check suppression            |
| Validation takes too long for complex scenarios | Run non-critical checks in background after render |
| False positives reduce developer trust        | Conservative defaults, improve heuristics iteratively |