# Sprint 5 — Viewport Preview & Responsive Testing

| Field           | Value                          |
| --------------- | ------------------------------ |
| Sprint          | 5                              |
| Duration        | 1 week                         |
| Goal            | Dashboard previews components at multiple viewports (mobile, tablet, desktop) and detects responsive issues |
| Status          | [ ] Not Started                |
| Depends On      | Sprint 4                       |
| Blocks          | Sprint 6                       |

---

## Objective

Developers can preview their component at different screen widths directly in the dashboard. StateLab detects common responsive issues: overflow, clipping, text wrapping problems, touch target sizes, and horizontal scrolling.

---

## Tech Stack Used This Sprint

| Layer                  | Choice             | Why                                                  |
| ---------------------- | ------------------ | ---------------------------------------------------- |
| Viewport Simulation    | Iframe resize       | Native browser rendering at exact width              |
| Overflow Detection     | `ResizeObserver` + DOM inspection | Detect content wider than container |
| Layout Shift Detection | `PerformanceObserver` (`layout-shift`) | Browser-native CLS tracking |
| Visual Comparison      | Canvas diff          | Quick same-viewport before/after comparison         |

---

## Tasks

### 5.1 — Viewport Selector

- [ ] Add viewport toolbar above the center preview panel:
  ```
  [📱 Mobile 320px] [📱 Mobile L 375px] [📱 Tablet 768px] [💻 Desktop 1440px] [↔ Custom] [⬜ Full Width]
  ```
- [ ] Default viewports (from config, overridable):
  | Preset         | Width  | Height | Device Reference         |
  | -------------- | ------ | ------ | ------------------------ |
  | Mobile S       | 320px  | 568px  | iPhone SE                |
  | Mobile M       | 375px  | 667px  | iPhone 12 mini           |
  | Mobile L       | 414px  | 896px  | iPhone 12 Pro Max        |
  | Tablet         | 768px  | 1024px | iPad                     |
  | Tablet L       | 1024px | 1366px | iPad Pro                 |
  | Desktop        | 1440px | 900px  | Standard laptop          |
  | Desktop XL     | 1920px | 1080px | Full HD monitor          |
- [ ] Custom viewport: width and height number inputs, "Apply" button
- [ ] "Full Width" mode: iframe fills available center panel space
- [ ] Iframe resizes to selected viewport width:
  - If viewport is narrower than panel: iframe centered with gray background around it
  - If viewport is wider than panel: iframe scales down with CSS `transform: scale()`, showing a "Viewing at X% scale" indicator
- [ ] Device frame: optional phone/tablet outline around the preview (cosmetic, toggle-able)
- [ ] Selected viewport persists per component in store

**Edge cases:**
- Viewport wider than physical screen — scale down, show zoom percentage
- Custom width = 0 or negative — minimum 100px, validation error
- Custom width > 4000px — allow but warn "Very large viewport"
- Rapid viewport switching — debounce iframe resize to avoid layout thrashing
- Component uses `window.innerWidth` — iframe's window has correct dimensions
- Component uses `matchMedia` — iframe's media queries match the viewport width
- Viewport selector overflow on narrow dashboard — horizontal scroll or dropdown
- Height doesn't matter for most responsive testing — but some components depend on vh units, so set it correctly
- Component uses `position: fixed` — works within iframe viewport
- Scrolling within viewport — iframe scroll works naturally

### 5.2 — Multi-Viewport Side-by-Side

- [ ] "Compare" mode: show 2-3 viewports simultaneously:
  ```
  ┌───────────┬───────────────┬──────────────────┐
  │  Mobile   │    Tablet     │     Desktop      │
  │  320px    │    768px      │     1440px       │
  │           │               │                  │
  │  [comp]   │    [comp]     │     [comp]       │
  └───────────┴───────────────┴──────────────────┘
  ```
- [ ] Each sub-preview is an independent iframe (same component, same scenario)
- [ ] Synced interactions: clicking in one viewport mirrors action in others (optional toggle)
- [ ] Compare mode toggles between single and multi view
- [ ] Each viewport has its own issue badge count

**Edge cases:**
- Three iframes × heavy component = high memory — lazy-load non-visible iframes
- Interaction sync: clicking a button in one → clicks in all — use `postMessage` to broadcast
- Different scroll positions across viewports — don't sync scroll by default
- User drags panel very narrow — switch to stacked vertical layout
- Scenario runs in compare mode — all iframes run the same scenario
- Console output from 3 iframes — merge into single console panel with viewport label on each entry

### 5.3 — Responsive Issue Detection

- [ ] Run automatic checks when a component renders at a given viewport:

  **Horizontal Overflow:**
  - [ ] After render, check: does any element's `scrollWidth > clientWidth` on `<body>` or `#statelab-root`?
  - [ ] Check: does any element extend beyond the viewport right edge? (element.getBoundingClientRect().right > viewport.width)
  - [ ] Report: element selector, how many pixels overflow, preview highlight
  - Severity: High (causes horizontal scrollbar on mobile)

  **Text Overflow / Truncation:**
  - [ ] Detect elements where `textContent` is visually truncated (element has `overflow: hidden` + `text-overflow: ellipsis` + text that would be wider)
  - [ ] Detect text that wraps excessively: single word or number on a line by itself
  - [ ] Report: element, full text, visible text
  - Severity: Medium (content may be lost)

  **Touch Target Size:**
  - [ ] For mobile viewports (< 768px), check interactive elements (buttons, links, inputs):
    - Minimum size: 44x44px (Apple) or 48x48px (Material)
    - Minimum spacing between targets: 8px
  - [ ] Report: element, actual size, required size
  - Severity: Medium (usability issue)

  **Font Size:**
  - [ ] For mobile viewports, flag text with `font-size < 12px`
  - [ ] Report: element, font size, recommended minimum
  - Severity: Low (readability)

  **Fixed Width Elements:**
  - [ ] Detect elements with explicit `width` in pixels that's wider than the viewport
  - [ ] Report: element, set width, viewport width
  - Severity: High (breaks layout)

  **Layout Shift:**
  - [ ] Use `PerformanceObserver` to track Cumulative Layout Shift (CLS) during render
  - [ ] Report CLS score: good (< 0.1), needs improvement (0.1-0.25), poor (> 0.25)
  - Severity: based on score

- [ ] Results panel in bottom bar (new tab alongside Console):
  ```
  ┌──────────────────────────────────────────────┐
  │ Issues (4)                              Filter│
  ├──────────────────────────────────────────────┤
  │ 🔴 Horizontal overflow at 320px              │
  │    .order-table extends 180px beyond viewport │
  │                                              │
  │ 🟡 Touch target too small                    │
  │    button.cancel-btn is 32x28px (min 44x44)  │
  │                                              │
  │ 🟡 Text truncated                            │
  │    .product-name: "Premium Wireless..."      │
  │    Full text: "Premium Wireless Headphones"  │
  │                                              │
  │ 🔵 Small font on mobile                      │
  │    .disclaimer: 10px (recommend 12px+)       │
  └──────────────────────────────────────────────┘
  ```
- [ ] Click an issue to highlight the element in the preview (overlay box)

**Edge cases:**
- Overflow is intentional (carousel, code block with horizontal scroll) — allow "dismiss" or "ignore for element" annotation
- Element is visually hidden (`display: none`, `visibility: hidden`) — skip
- Element is off-screen but will scroll into view — still check, but lower severity
- Pseudo-elements cause overflow — detect `::before`, `::after` computed styles
- SVG elements overflow — check SVG viewBox vs container
- `position: absolute` elements extending outside container — detect and report
- Iframe itself has overflow — detect `<html>` or `<body>` overflow
- Dynamic content loaded after initial render — re-run checks after 2 seconds or after API responses complete
- CSS transforms (`scale`, `translate`) — use `getBoundingClientRect()` which accounts for transforms
- `zoom` CSS property — account for zoom when measuring
- Issue is in a wrapper/provider, not the user's component — try to attribute to user's component code

### 5.4 — Viewport Breakpoint Detection

- [ ] Analyze component across all default viewports to find CSS breakpoints:
  - Render at widths from 320 to 1440 in 10px increments (background, not visible)
  - Detect where layout changes significantly (element count changes, positions shift)
  - Report discovered breakpoints
- [ ] Display breakpoints on a visual ruler above the preview:
  ```
  320 ──── 375 ──── 768 ──────── 1024 ──────── 1440
  ^        ^        ^             ^              ^
  (red)    (yellow) (yellow)      (green)        (green)
  issues:3 issues:1 issues:0     issues:0       issues:0
  ```
- [ ] Clicking a breakpoint marker jumps to that viewport

**Edge cases:**
- Component has no breakpoints (fixed width) — show "No responsive breakpoints detected"
- Dozens of breakpoints (CSS-in-JS with frequent changes) — group nearby ones (within 20px)
- Background rendering 100+ widths — do this progressively, don't block UI
- Breakpoint detection takes > 5 seconds — show progress bar, allow cancel

---

## Definition of Done

- [ ] Viewport selector shows all preset sizes
- [ ] Clicking a viewport resizes the iframe and component renders correctly
- [ ] Custom viewport width/height input works
- [ ] Components using `matchMedia` respond to viewport changes
- [ ] Horizontal overflow is detected and reported with element selector
- [ ] Touch target size warnings appear for mobile viewports
- [ ] Text truncation is detected
- [ ] Issues panel shows all detected issues with severity
- [ ] Clicking an issue highlights the element in preview
- [ ] Compare mode shows 2-3 viewports side by side
- [ ] Viewport selection persists per component
- [ ] Scaling works when viewport is wider than the panel
- [ ] CI passes with all new tests

---

## Risks

| Risk                                         | Mitigation                                         |
| -------------------------------------------- | -------------------------------------------------- |
| Overflow detection false positives            | Allow dismiss/ignore per element                   |
| Multi-iframe memory consumption              | Limit to 3 simultaneous iframes, lazy loading      |
| Breakpoint scan is slow                      | Progressive rendering, caching, cancel support     |
| CSS-in-JS runtime styles hard to inspect     | Use `getComputedStyle` and `getBoundingClientRect` |
| Touch target standards vary                  | Use Apple's 44px minimum, configurable             |
