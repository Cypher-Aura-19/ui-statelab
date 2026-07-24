# Sprint 6 — Light & Dark Mode Preview + Theme Testing

| Field           | Value                          |
| --------------- | ------------------------------ |
| Sprint          | 6                              |
| Duration        | 1 week                         |
| Goal            | Components can be previewed in light and dark mode; StateLab forces theme context and detects theme-related rendering problems |
| Status          | [ ] Not Started                |
| Depends On      | Sprint 5                       |
| Blocks          | Sprint 7                       |

---

## Objective

Developers can toggle light/dark mode for the **component preview** (independent from the dashboard's own theme). StateLab injects the correct theme context, applies `prefers-color-scheme` media overrides, and detects contrast and visibility issues in each theme.

---

## Tech Stack Used This Sprint

| Layer                    | Choice               | Why                                             |
| ------------------------ | -------------------- | ------------------------------------------------ |
| Media Query Override     | Chromium CDP / CSS override | Force `prefers-color-scheme` inside iframe |
| Contrast Checking        | WCAG algorithm (custom) | Lightweight, no external dependency           |
| Color Extraction         | `getComputedStyle`   | Read actual rendered colors                      |
| Theme Context Injection  | Provider wrappers (Sprint 3) | Wrap component in user's ThemeProvider    |

---

## Tasks

### 6.1 — Preview Theme Toolbar

- [ ] Add theme toggle to the viewport toolbar (above center preview):
  ```
  [☀ Light] [🌙 Dark] [🔄 System] [⚡ Side-by-Side]
  ```
- [ ] **Light**: force light mode in preview iframe
- [ ] **Dark**: force dark mode in preview iframe
- [ ] **System**: follow the user's OS preference
- [ ] **Side-by-Side**: show light and dark simultaneously (two iframes, same component, same props):
  ```
  ┌─────────────────┬─────────────────┐
  │   Light Mode    │   Dark Mode     │
  │                 │                 │
  │   [component]   │   [component]   │
  │                 │                 │
  └─────────────────┴─────────────────┘
  ```
- [ ] Preview theme is independent of the dashboard theme:
  - Dashboard can be dark while preview is light, and vice versa
  - Dashboard theme toggle stays in header bar (from Sprint 1)
  - Preview theme toggle is in the preview toolbar
- [ ] Selected preview theme persists per component in store

**Edge cases:**
- Side-by-side + compare viewports = 6 iframes — cap at 4, warn user about memory
- Component doesn't support dark mode — still show it, but no visible change
- User toggles rapidly — debounce theme switches (200ms)
- Side-by-side on narrow dashboard — stack vertically instead of horizontal
- Scenario running + theme switch — keep scenario active, just re-apply theme

### 6.2 — Force `prefers-color-scheme` in Iframe

- [ ] Method 1 (preferred): CSS media override via Vite plugin
  ```ts
  // Inject into iframe <head>
  // For dark mode:
  const style = document.createElement('style')
  style.textContent = `
    @media (prefers-color-scheme: light) {
      /* Override to prevent matching */
    }
  `
  ```
- [ ] Method 2 (robust): Override `window.matchMedia` inside iframe:
  ```ts
  const originalMatchMedia = window.matchMedia
  window.matchMedia = (query: string) => {
    if (query === '(prefers-color-scheme: dark)') {
      return {
        matches: forcedTheme === 'dark',
        media: query,
        addEventListener: (type, cb) => { /* track for updates */ },
        removeEventListener: () => {},
        // ...full MediaQueryList interface
      }
    }
    return originalMatchMedia(query)
  }
  ```
- [ ] Ensure override fires BEFORE any component code reads `matchMedia`
- [ ] When theme changes, dispatch `change` event on tracked `MediaQueryList` objects so components react
- [ ] Set `<html>` class or attribute for Tailwind dark mode:
  - Detect if project uses Tailwind `class` strategy → add/remove `dark` class on `<html>`
  - Detect if project uses Tailwind `media` strategy → `matchMedia` override is sufficient
  - Detect if project uses `data-theme` attribute → set `data-theme="dark"` on `<html>`

**Edge cases:**
- Component reads `matchMedia` at module scope (top-level, before render) — override must be in place before dynamic import
- Component uses CSS `@media (prefers-color-scheme: dark)` — `matchMedia` override alone doesn't affect CSS evaluation; need CSS override injection too
- Component uses both class-based and media-based dark mode — handle both
- Third-party library checks theme differently — best-effort, document limitations
- Component stores theme in localStorage — may conflict with forced theme; offer to clear
- Component uses `color-scheme` CSS property — set on `<html>` element
- Next.js `next-themes` library — detect and integrate with its `ThemeProvider`
- Component uses CSS custom properties for theming — forcing `prefers-color-scheme` triggers correct properties if properly authored
- `matchMedia` polyfill in user's code — our override should run first

### 6.3 — Theme Context Provider Integration

- [ ] Extend the wrapper system (Sprint 3) with theme-aware wrapping:
  ```ts
  // Auto-detected theme providers
  const KNOWN_THEME_PROVIDERS = [
    {
      package: 'next-themes',
      import: "import { ThemeProvider } from 'next-themes'",
      component: 'ThemeProvider',
      lightProps: { forcedTheme: 'light' },
      darkProps: { forcedTheme: 'dark' },
    },
    {
      package: '@mui/material',
      import: "import { ThemeProvider, createTheme } from '@mui/material'",
      component: 'ThemeProvider',
      lightProps: { theme: 'createTheme({ palette: { mode: "light" } })' },
      darkProps: { theme: 'createTheme({ palette: { mode: "dark" } })' },
    },
    {
      package: 'styled-components',
      import: "import { ThemeProvider } from 'styled-components'",
      // Needs user's theme objects — prompt to configure
    },
    {
      package: '@chakra-ui/react',
      import: "import { ChakraProvider, extendTheme } from '@chakra-ui/react'",
      component: 'ChakraProvider',
      lightProps: { colorMode: 'light' },
      darkProps: { colorMode: 'dark' },
    },
  ]
  ```
- [ ] Auto-detect installed theme library from user's `package.json`
- [ ] Prompt user to configure if theme provider needs custom theme objects
- [ ] When preview theme toggle is clicked, update the wrapper provider props

**Edge cases:**
- User has custom theme provider not in our known list — allow manual configuration via `statelab.config.ts`
- Multiple theme libraries installed — user must pick which one to use
- Theme provider needs context from other providers (e.g., MUI + Emotion) — nesting order matters
- Theme objects are large/complex — accept import path, not inline objects
- Theme provider errors when theme mode changes — catch in ErrorBoundary

### 6.4 — Contrast & Visibility Checks

- [ ] After rendering in each theme mode, scan for issues:

  **Insufficient Contrast:**
  - [ ] Walk all text elements in the iframe DOM
  - [ ] Get `color` and `background-color` via `getComputedStyle`
  - [ ] If `background-color` is `transparent`, walk up parents until finding a non-transparent background
  - [ ] Calculate contrast ratio using WCAG 2.1 formula:
    ```
    ratio = (L1 + 0.05) / (L2 + 0.05)
    where L1 = lighter relative luminance, L2 = darker
    ```
  - [ ] Thresholds:
    - Normal text (< 18px or < 14px bold): 4.5:1 minimum (AA)
    - Large text (≥ 18px or ≥ 14px bold): 3:1 minimum (AA)
    - Enhanced (AAA): 7:1 / 4.5:1
  - [ ] Report: element, foreground color, background color, ratio, required ratio, pass/fail level
  - Severity: High (accessibility)

  **Invisible Elements:**
  - [ ] Detect text with same color as background (contrast ratio < 1.1:1)
  - [ ] Detect interactive elements (`<button>`, `<a>`, `<input>`) with no visible border, background, or text contrast
  - Severity: High (invisible UI)

  **Missing Dark Mode Styles:**
  - [ ] Compare element colors between light and dark:
    - If text color is the same in both modes but background changed → possible visibility issue
    - If background changed but border color didn't → possible design inconsistency
  - [ ] Report elements that have potential dark mode issues

  **Icon/Image Visibility:**
  - [ ] Detect `<img>` or `<svg>` elements that might be invisible on dark backgrounds:
    - SVG with hardcoded light-colored fills
    - Images without transparency handling
  - Severity: Medium

- [ ] Results go into the Issues panel (alongside responsive issues from Sprint 5):
  ```
  │ 🔴 Low contrast in dark mode                    │
  │    .price-label: #666 on #333 (ratio 2.1:1)     │
  │    Required: 4.5:1 (AA normal text)              │
  │                                                  │
  │ 🔴 Invisible text in dark mode                   │
  │    .subtitle: #222 on #1a1a1a (ratio 1.05:1)    │
  │                                                  │
  │ 🟡 Border invisible in dark mode                 │
  │    .card: border-color #e5e5e5 on #1a1a1a        │
  │    Not visible — consider lighter border         │
  ```

**Edge cases:**
- Background is a gradient — sample at text position, report as "approximate"
- Background is an image — cannot compute contrast programmatically, skip with note
- Element uses `opacity < 1` — factor into contrast calculation
- Element uses `mix-blend-mode` — skip, too complex to compute
- CSS `filter` affects colors — use computed pixel values if possible
- Text is inside SVG — check SVG fill/stroke vs background
- Pseudo-element provides background — walk `::before`/`::after` computed styles
- `backdrop-filter: blur()` — note that background is blurred, contrast may vary
- Overlay/modal with semi-transparent backdrop — compute effective background color
- Very large DOM (1000+ text nodes) — batch processing, don't freeze UI
- Component hasn't rendered yet (still loading) — wait for render-complete signal before scanning

### 6.5 — Theme-Specific Scenario Variants

- [ ] Scenarios can specify a theme:
  ```ts
  // api-error.state.ts
  export const scenario: Scenario = {
    name: "API Error",
    // ...
    theme: "dark",  // NEW: run this scenario in dark mode
  }
  ```
- [ ] "Duplicate for other theme" button:
  - Creates a copy of the scenario with the opposite theme
  - Naming: "API Error (Light)" → "API Error (Dark)"
- [ ] "Run in all themes" option:
  - Executes scenario once in light and once in dark
  - Reports issues from both runs
  - Side-by-side results comparison

**Edge cases:**
- Scenario has `theme: "dark"` but component has no dark mode → runs anyway, no error
- "Run in all themes" with compare viewports → could be 6 combinations, limit to one viewport at a time
- Theme switch mid-scenario (e.g., component has theme toggle button) → theme override is a default, component can override

---

## Definition of Done

- [ ] Preview theme toolbar shows Light / Dark / System / Side-by-Side options
- [ ] Selecting Dark forces the preview to render in dark mode regardless of OS setting
- [ ] Components using `prefers-color-scheme` media query respond to the forced theme
- [ ] Components using Tailwind `dark:` classes respond to the forced theme
- [ ] Components using `next-themes` ThemeProvider respond to the forced theme
- [ ] Side-by-side shows light and dark previews simultaneously
- [ ] Contrast checker detects low-contrast text and reports WCAG ratio
- [ ] Invisible elements in dark mode are detected and flagged
- [ ] Issues appear in the Issues panel with severity and element details
- [ ] Clicking a contrast issue highlights the element in preview
- [ ] Scenarios can specify a theme and execute correctly
- [ ] "Run in all themes" produces results for both modes
- [ ] Preview theme is independent of dashboard theme
- [ ] CI passes with all new tests

---

## Risks

| Risk                                          | Mitigation                                         |
| --------------------------------------------- | -------------------------------------------------- |
| `matchMedia` override doesn't affect CSS rules | Combine with CSS injection approach               |
| Contrast calculation inaccurate on gradients   | Mark as approximate, allow dismiss                |
| Theme provider auto-detection misidentifies    | Allow manual override in config                   |
| Side-by-side + responsive = too many iframes   | Cap total iframes, warn user                      |
| Component re-renders on theme change cause perf issues | Debounce theme switches               |
