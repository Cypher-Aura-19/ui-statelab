# Sprint 9 — Automated Accessibility Checks

| Field           | Value                          |
| --------------- | ------------------------------ |
| Sprint          | 9                              |
| Duration        | 1.5 weeks                     |
| Goal            | StateLab runs automated accessibility audits on components, reports violations in the Issues panel, and generates a11y-focused scenarios |
| Status          | [ ] Not Started                |
| Depends On      | Sprint 5 (Issues Panel), Sprint 8 (Screenshot baseline) |
| Blocks          | Sprint 10                      |

---

## Objective

Every time a component renders in the preview — at any viewport, in any theme, under any scenario — StateLab automatically runs an accessibility audit. The results (violations, warnings, best practices) appear in the Issues panel alongside responsive and contrast issues. Developers can inspect each violation, see the affected DOM element, and learn how to fix it.

---

## Tech Stack Used This Sprint

| Layer                  | Choice                    | Why                                                  |
| ---------------------- | ------------------------- | ---------------------------------------------------- |
| Audit Engine           | `axe-core` (Deque Labs)  | Industry standard, comprehensive rule set, actively maintained |
| Rule Filtering         | Custom config             | Let users disable rules they don't need              |
| Issue Deduplication    | Custom (by rule + selector) | Same violation across viewports → grouped         |
| ARIA Checker           | `@testing-library/dom` + custom | Validate aria attributes consistency          |
| Keyboard Simulation    | Playwright (headless short-term) | Tab through focusable elements             |
| Focus Order Checker    | Custom                    | Tab through all focusable elements, verify order     |

---

## Tasks

### 9.1 — axe-core Integration in Iframe

- [ ] Install `axe-core` as dependency of `@statelab/runtime`
- [ ] Create accessibility audit service inside iframe:
  ```ts
  interface A11yResult {
    violations: A11yViolation[]
    passes: A11yPass[]
    incomplete: A11yIncomplete[]
    inapplicable: string[]
    timestamp: number
  }

  interface A11yViolation {
    id: string                // "color-contrast", "aria-required-attr", etc.
    impact: "minor" | "moderate" | "serious" | "critical"
    description: string       // human-readable description
    help: string              // how to fix
    helpUrl: string           // link to Deque University docs
    tags: string[]            // "wcag2a", "wcag2aa", "best-practice", etc.
    nodes: A11yNode[]         // affected DOM elements
    viewport: string          // viewport at time of audit
    theme: string             // theme at time of audit
  }

  interface A11yNode {
    selector: string          // CSS selector
    html: string              // outerHTML snippet
    target: string[]          // axe's target array
    failureSummary: string    // summary of what's wrong
    screenshot?: string       // base64 of highlighted element
  }
  ```

- [ ] Run `axe.run()` after component renders:
  ```ts
  import axe from 'axe-core'

  async function runA11yAudit(context?: string): Promise<A11yResult> {
    const result = await axe.run(document, {
      runOnly: ['wcag2a', 'wcag2aa', 'wcag2aaa', 'best-practice'],
      resultTypes: ['violations', 'passes', 'incomplete'],
      elementRef: false,  // don't keep DOM references, serialize selectors instead
    })
    return serializeResult(result)
  }
  ```

- [ ] Send results to dashboard via `postMessage`:
  ```ts
  { type: "a11y-result", result: A11yResult }
  ```

- [ ] Auto-run on:
  - Component mounted (initial render)
  - Viewport change (different breakpoint may change layout)
  - Theme change (dark mode may introduce contrast issues)
  - Scenario step execution (after API response is rendered)
  - Prop change (different content may change heading structure)

- [ ] Debounce auto-runs: skip if another audit ran within 500ms

**Edge cases:**
- Component is completely empty (no DOM) — axe returns zero violations, show "No issues found"
- Component is behind authentication — not applicable, we're testing in isolation
- Component is very large DOM (5000+ elements) — axe may take 2-5 seconds; show loading state
- `axe.run` throws an error (bug in axe) — catch, log, don't crash the iframe
- Multiple audit requests queued — only run latest, drop stale ones
- axe-core version conflicts with user's dependencies — always bundle our own copy
- Shadow DOM components — axe supports shadow DOM by default, verify
- Web components — axe supports them, verify
- `aria-hidden` elements hiding visible content — axe detects this, report it

### 9.2 — A11y Results in Issues Panel

- [ ] Add "Accessibility" tab to the bottom Issues panel alongside Console / Issues / Screenshots
- [ ] Results display:
  ```
  ┌──────────────────────────────────────────────┐
  │ Accessibility (15)            Filter: [All ▼] │
  ├──────────────────────────────────────────────┤
  │ 🔴 Critical (3)                               │
  │   • [aria-required-attr] Button is missing    │
  │     required aria attributes                  │
  │     → <button class="icon-btn">               │
  │     → Add: aria-label="Close"                 │
  │     → Fix: <button aria-label="Close">...</>  │
  │     📍 Preview | 📖 Docs                      │
  │                                               │
  │   • [color-contrast] Text in .price-label     │
  │     has insufficient contrast                 │
  │     → #666 on #333 (ratio 2.1:1)              │
  │     → WCAG AA requires 4.5:1                  │
  │     📍 Preview | 📖 Docs                      │
  │                                               │
  │ 🟠 Serious (5)                                │
  │ 🟡 Moderate (4)                               │
  │ ⚪ Minor (3)                                  │
  └──────────────────────────────────────────────┘
  ```
- [ ] Each violation shows:
  - Severity badge (critical/serious/moderate/minor)
  - Rule ID and description
  - Affected element (HTML snippet, truncated)
  - Failure summary
  - '📍 Preview' button → highlights element in the component preview
  - '📖 Docs' button → opens axe help page for that rule
  - Viewport/theme context badges: "320px • Dark"

- [ ] Grouping options:
  - By severity (default)
  - By WCAG level (A, AA, AAA)
  - By rule type (color, ARIA, structure, etc.)
  - By viewport

- [ ] Count badge on the Accessibility tab: total violations | critical count

**Edge cases:**
- Zero violations — show green success state: "✅ No accessibility issues detected at this viewport/theme"
- 50+ violations for a complex component — virtualize list, show count breakdown by category first
- Same violation in multiple viewports — merge if same element, show "Appears in 3 viewports"
- Violation in a wrapper/provider, not user's component — attribute to wrapper, but show the actual element
- Violation in third-party library (date picker, chart) — still show, mark as "Third-party component"
- User dismisses a violation ("This is intentional") — store dismissal in localStorage, hide in future audits
- Violation disappears after component re-render (race condition) — re-audit on next render complete

### 9.3 — Element Highlighting in Preview

- [ ] When user clicks "📍 Preview" on a violation:
  1. Send `postMessage` to iframe: `{ type: "highlight-element", selector: "button.icon-btn" }`
  2. Iframe finds the element and applies a visual highlight overlay:
     ```css
     outline: 3px solid #ff4444;
     outline-offset: 2px;
     background-color: rgba(255, 68, 68, 0.1);
     ```
  3. Auto-scroll element into view if needed
  4. Show a floating tooltip near the element with violation summary:
     ```
     ┌─────────────────────┐
     │ 🔴 aria-required-attr │
     │ Add aria-label      │
     └─────────────────────┘
     ```
  5. Tooltip disappears after 3 seconds or on next interaction
- [ ] Allow multiple highlights simultaneously (user selects multiple violations)
- [ ] "Clear highlights" button in toolbar
- [ ] If element no longer exists in DOM (conditional render), show "Element not currently rendered" message

**Edge cases:**
- Element is inside a shadow DOM — highlight the shadow host, note shadow DOM context
- Element has `display: none` — scroll to it but note "Element is hidden"
- Element is scrolled far down — smooth scroll to it before highlighting
- Multiple violations on same element — combine into a single highlight with badge showing violation count
- Element is the same as previous highlight — just flash the existing highlight instead of redoing

### 9.4 — Keyboard Navigation Check

- [ ] Create keyboard navigation auditor in iframe:
  ```ts
  interface KeyboardResult {
    focusableElements: FocusableElement[]
    tabOrder: string[]           // selectors in tab order
    tabTraps: string[]           // elements that trap focus
    missingFocusIndicators: string[]  // elements that don't show :focus-visible
    totalTabs: number
    lastElement: string | null   // what's last focusable element
  }
  ```

- [ ] Audit process:
  1. Get all focusable elements: `button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])`
  2. Programmatically tab through them (simulate with `document.activeElement` tracking)
  3. Record tab order
  4. Check each for visible focus indicator: `outline-style !== 'none' && outline-width !== '0px'`
  5. Detect tab traps: pressing Tab at last focusable element doesn't wrap or close
  6. Detect missing skip-to-content link

- [ ] Report in Issues panel:
  ```
  │ 🟠 Keyboard (3)                                 │
  │   • [tab-order] Tab order is non-standard        │
  │     → 1. Search input → 2. Sort button           │
  │     → Expected: 1. Sort button → 2. Search input │
  │     → Layout order doesn't match visual order    │
  │                                                   │
  │   • [focus-indicator] 4 elements lack focus ring  │
  │     → button.sort-btn, a.product-link, ...        │
  │     → Add :focus-visible outline                  │
  │                                                   │
  │   • [tab-trap] Focus trapped in filter modal      │
  │     → Tab navigates within modal, never exits     │
  │     → Add Escape handler to close                 │
  ```

**Edge cases:**
- Component opens a modal/dialog — tab trap inside dialog is expected behavior; distinguish from unwanted traps
- `tabindex > 0` elements — flag as anti-pattern, suggest using `tabindex="0"` instead
- Custom focusable elements (div with `role="button"`) — check they have `tabindex="0"`
- Contenteditable elements — treat as focusable
- Disabled elements — skip, they're not focusable
- Element is focusable but hidden (`aria-hidden="true"`) — flag as confusing
- Inert or `display: none` elements — skip
- Component with no focusable elements — show warning: "No focusable elements found. Is this component interactive?"
- Very long tab order (50+ elements) — list first 10, then "and 42 more..." with expand button

### 9.5 — Landmark & Structure Checks

- [ ] Audit page structure for landmarks:
  - Is there a `<main>` or `role="main"`?
  - Is there a `<nav>` or `role="navigation"`?
  - Are there multiple `<nav>` elements — do they have distinct `aria-label`?
  - Is there a `<h1>` element?
  - Do headings skip levels (h1 → h3 without h2)?
  - Are there duplicate `id` attributes?
  - Are `<section>`s and `<article>`s labeled with `aria-labelledby`?

- [ ] Report:
  ```
  │ 🟠 Structure (2)                                  │
  │   • [heading-order] Heading level skipped          │
  │     → h1 "Products" → h3 "Filter by category"     │
  │     → Use h2 instead of h3 for subsection         │
  │                                                     │
  │   • [duplicate-id] Duplicate ID "price-label"     │
  │     → Found on 3 elements                          │
  │     → IDs must be unique for proper ARIA support  │
  ```

**Edge cases:**
- Component is a single button or small widget — no `<main>` or `<h1>` is expected; only flag if component is a full page
- Component is a page section (e.g., just the footer) — structure rules may not apply; allow rule suppression per component
- Multiple components in compare mode — audit each iframe independently
- Headings inside shadow DOM — check both light DOM and shadow DOM

### 9.6 — A11y-Focused Scenario Templates

- [ ] New scenario templates specifically for accessibility:
  ```
  ♿ Accessibility Scenario Templates
    📋 Keyboard Navigation — Tab through all elements, verify focus
    📋 Screen Reader — Verify aria-labels and roles
    📋 Zoom 200% — Component layout at 200% browser zoom
    📋 Reduced Motion — Component with prefers-reduced-motion
    📋 High Contrast — Component in Windows High Contrast mode
    📋 No JavaScript — (note: StateLab runs on JS, but check core structure)
    📋 Long Content — Verify text overflow with extreme content length
    📋 Focus Order — Verify tab order matches visual order
  ```
- [ ] Each template generates a scenario that:
  - Sets up the component with appropriate props
  - Configures viewport (for zoom templates)
  - Runs the relevant a11y audit automatically
  - Reports results in the Issues panel

**Edge cases:**
- Screen reader template cannot truly test with a real screen reader — note this as a limitation, recommend dedicated screen reader testing
- Zoom 200% may break the iframe layout differently than real browser zoom — document the difference
- `prefers-reduced-motion` override works via `matchMedia` override (same approach as Sprint 6 theme)
- High Contrast mode detection — limited in iframe; use CSS media query override

### 9.7 — A11y Configuration & Rule Management

- [ ] Global and per-component a11y configuration:
  ```ts
  // statelab.config.ts
  export default defineConfig({
    a11y: {
      enabled: true,
      rules: {
        "color-contrast": { enabled: true, level: "AA" },  // AA or AAA
        "region": { enabled: false },  // disable region/landmark requirement
      },
      impact: ["critical", "serious"],  // only show these severities
      keyboard: {
        enabled: true,
        tabTrapDetection: true,
        focusIndicatorCheck: true,
      },
    }
  })
  ```
- [ ] Per-violation dismissal: "Don't show this again for this component"
- [ ] "Export A11y Report" — generates a JSON or markdown report with all violations:
  ```md
  # Accessibility Report: OrdersPage
  
  ## Summary
  - Critical: 3
  - Serious: 5
  - Moderate: 4
  - Minor: 3
  
  ## Critical Violations
  1. **aria-required-attr** — Button missing aria-label
     - Element: `button.icon-btn`
     - Fix: Add `aria-label="Close"`
     - Viewport: all • Theme: all
     - WCAG: 4.1.2 (A)
  ```
- [ ] Export formats: Markdown, JSON, CSV
- [ ] "Baseline" feature: save current audit results as a baseline, only show new violations in future audits

**Edge cases:**
- User disables all rules — show "All a11y checks disabled" state
- Rule configuration changes mid-session — re-run applicable audits immediately
- Custom rules not in axe-core's set — document limitation, suggest adding via axe plugin
- Baseline becomes outdated (component redesigned) — "Baseline is 30 days old — suggest updating"
- A11y config conflicts (rule enabled in one place, disabled in another) — most specific wins (per-component > global)

---

## Definition of Done

- [ ] axe-core audit runs automatically after component renders
- [ ] Violations appear in the Accessibility tab of the Issues panel
- [ ] Violations are grouped by severity with correct counts
- [ ] Clicking "📍 Preview" highlights the offending element in the component
- [ ] Keyboard navigation check detects tab order issues and missing focus indicators
- [ ] Structure check detects heading order, landmark, and duplicate ID issues
- [ ] A11y scenario templates are available for common accessibility patterns
- [ ] Violations can be dismissed per component
- [ ] A11y report can be exported as Markdown or JSON
- [ ] Baseline feature suppresses known violations
- [ ] Rule configuration is respected (disable rules, set levels)
- [ ] Audit re-runs on viewport change, theme change, and scenario step execution
- [ ] CI passes with all new tests

---

## Risks

| Risk                                          | Mitigation                                        |
| --------------------------------------------- | ------------------------------------------------- |
| axe-core is slow on large components          | Run in a web worker, show progress indicator      |
| axe-core false positives for styled components | Provide per-component rule overrides              |
| Keyboard tab simulation is fragile            | Use Playwright for reliable keyboard simulation   |
| Shadow DOM/Web Component support varies       | Test with popular component libraries (MUI, Radix)|
| A11y results overwhelm users                  | Default to showing critical/serious only          |
| Baseline management gets complex              | Start simple: one baseline per component, date-stamped |