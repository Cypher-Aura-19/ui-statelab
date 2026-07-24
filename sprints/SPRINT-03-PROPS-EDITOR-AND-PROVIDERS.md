# Sprint 3 — Component Props Editor & Provider Configuration

| Field           | Value                          |
| --------------- | ------------------------------ |
| Sprint          | 3                              |
| Duration        | 1.5 weeks                     |
| Goal            | Right panel shows editable props for the selected component, and developers can configure app-level providers (Router, Theme, etc.) |
| Status          | [ ] Not Started                |
| Depends On      | Sprint 2                       |
| Blocks          | Sprint 4                       |

---

## Objective

When a component is selected, the right panel populates with its props (inferred from TypeScript types). Developers can edit prop values in a form UI and see the component update live. Additionally, developers can configure wrapper providers so components that depend on Router, Theme, Redux, etc. render correctly.

---

## Tech Stack Used This Sprint

| Layer                  | Choice             | Why                                                  |
| ---------------------- | ------------------ | ---------------------------------------------------- |
| Type Extraction        | TypeScript Compiler API | Full type resolution including generics, unions |
| Prop Form UI           | Custom controls     | Need deep control over each prop type's editor      |
| JSON Schema            | Generated from TS   | Intermediate representation for prop shapes          |
| State Management       | Zustand             | Lightweight, no boilerplate, good for cross-panel state |
| Color Picker           | `react-colorful`    | Tiny, accessible, no dependencies                   |
| Code Editor (inline)   | `@monaco-editor/react` | For complex prop values (objects, functions)    |

---

## Tasks

### 3.1 — TypeScript Prop Extraction

- [ ] Create `PropExtractor` service in `@statelab/runtime`:
  ```ts
  interface PropDefinition {
    name: string
    type: PropType
    required: boolean
    defaultValue: unknown | undefined
    description: string | undefined  // from JSDoc
    enumValues: string[] | undefined // for union literal types
  }

  type PropType =
    | { kind: "string" }
    | { kind: "number" }
    | { kind: "boolean" }
    | { kind: "object"; properties: PropDefinition[] }
    | { kind: "array"; itemType: PropType }
    | { kind: "enum"; values: Array<string | number> }
    | { kind: "union"; types: PropType[] }
    | { kind: "function"; signature: string }
    | { kind: "ReactNode" }
    | { kind: "ReactElement" }
    | { kind: "unknown"; typeString: string }
  ```
- [ ] Extraction process:
  1. Use TypeScript Compiler API to create a program for the component file
  2. Find the target component's function declaration
  3. Get the props parameter type
  4. Resolve the type (follow type aliases, interfaces, intersections)
  5. Recursively extract each property into `PropDefinition`
  6. Extract JSDoc comments as descriptions
  7. Detect default values from destructuring defaults
- [ ] Expose via API: `GET /__statelab/api/components/:id/props`
- [ ] Cache extracted props, invalidate on file change

**Edge cases:**
- Props defined as inline type: `function Button({ label }: { label: string })` — extract from inline
- Props defined as interface: `function Button(props: ButtonProps)` — follow `ButtonProps`
- Props defined with intersection: `ButtonProps & HTMLAttributes<HTMLButtonElement>` — merge all properties
- Props with generics: `function List<T>({ items }: { items: T[] })` — show as `unknown[]` with note
- Props with `React.ComponentProps<typeof OtherComponent>` — resolve to other component's props
- Props with `Pick<>`, `Omit<>`, `Partial<>` — resolve the utility type
- Props with index signatures `[key: string]: unknown` — show as "additional properties allowed"
- Props from `React.FC<Props>` pattern — extract type argument
- Forwarded ref components — extract props, ignore ref
- Component has no props — show "This component accepts no props"
- Component has 50+ props (e.g., wrapping HTML element) — group: own props first, inherited props collapsed
- Optional props with complex defaults — show default value if statically detectable
- Union types: `variant: "primary" | "secondary" | "ghost"` — show as dropdown
- Union of different types: `value: string | number` — show type selector + appropriate input
- Callback props: `onClick: (e: MouseEvent) => void` — show as non-editable with "function" badge
- ReactNode props: `children: ReactNode` — provide text input + JSX input toggle
- Deeply nested object props — limit display to 4 levels deep
- Circular types — detect and break the cycle with "circular reference" marker
- Type from external package (`@types/...`) — resolve if available, show package name otherwise
- Type extraction takes > 2 seconds — show loading state, cache aggressively

### 3.2 — Props Editor UI

- [ ] Render a form in the right panel based on extracted `PropDefinition[]`:

  | Prop Type    | Editor Control                                          |
  | ------------ | ------------------------------------------------------- |
  | `string`     | Text input (single line) or textarea (if multiline hint) |
  | `number`     | Number input with step controls                          |
  | `boolean`    | Toggle switch                                            |
  | `enum`       | Dropdown select or radio buttons (≤ 4 options)           |
  | `object`     | Collapsible nested form or JSON editor                   |
  | `array`      | List with add/remove/reorder items                       |
  | `function`   | Badge "function" (not editable) or mock function toggle  |
  | `ReactNode`  | Text input with "Switch to JSX" toggle                   |
  | `union`      | Type selector + corresponding input                      |
  | `unknown`    | JSON code editor                                         |

- [ ] Each prop field shows:
  - Name (bold if required)
  - Type badge
  - Description (from JSDoc) as helper text
  - Default value indicator
  - Reset to default button
  - "Required" indicator
- [ ] "Reset All" button at top of props panel
- [ ] "Copy as JSX" button — copies current props as JSX spread: `<Button variant="primary" size="lg" />`
- [ ] Prop changes update the iframe preview in real-time (debounced 150ms)
- [ ] Prop values preserved when switching viewports but cleared when switching components

**Edge cases:**
- Extremely long string value — textarea auto-grows, max height with scroll
- Number input with no min/max — allow any valid number
- Number input: `NaN`, `Infinity` — validate, show error
- Boolean that's undefined by default — tri-state: true / false / undefined
- Enum with 20+ values — switch from radio to searchable dropdown
- Nested object 5 levels deep — collapse inner levels by default
- Array with 100+ items — virtualize, show count
- Editing a prop while component is crashed — still allow editing, auto-retry render
- Prop name conflicts with HTML attributes — show component prop, note conflict
- String prop that expects specific format (URL, email, color) — detect from JSDoc `@format` or name heuristic, show appropriate input
- Color string prop (name contains "color" or "Color") — show color picker
- Large JSON in object prop — Monaco editor with syntax highlighting
- Undo/redo for prop changes — `Ctrl+Z` / `Ctrl+Shift+Z` in prop panel

### 3.3 — Mock Function Props

- [ ] For function/callback props, provide mock implementations:
  ```ts
  // Auto-generated mock for onClick
  const mockOnClick = (...args: unknown[]) => {
    console.log("[StateLab] onClick called with:", ...args)
    // Log to dashboard console panel
  }
  ```
- [ ] Dashboard shows a "Calls" log for each function prop:
  - Timestamp
  - Arguments (serialized)
  - Call count badge
- [ ] Toggle: "No-op" (does nothing) vs "Logging" (logs to console panel)
- [ ] For `onSubmit`-style handlers: option to prevent default

**Edge cases:**
- Async callback prop — mock returns `Promise.resolve()`
- Callback that must return a value — try to infer from return type, default to `undefined`
- Event handlers with specific event types — pass through the real event object
- Callback called during mount (`useEffect` calls `onInit`) — capture and log
- Rapid-fire callbacks (scroll, mousemove) — throttle logging to 10/second

### 3.4 — Provider Configuration

- [ ] Create a "Wrappers" section in settings or per-component config:
  ```ts
  // statelab.config.ts
  export default defineConfig({
    wrappers: [
      {
        name: "Theme Provider",
        import: "import { ThemeProvider } from '@/components/ThemeProvider'",
        component: "ThemeProvider",
        defaultProps: { theme: "light" }
      },
      {
        name: "React Query",
        import: "import { QueryClientProvider, QueryClient } from '@tanstack/react-query'",
        component: "QueryClientProvider",
        defaultProps: {},
        setup: "const queryClient = new QueryClient()"
      },
      {
        name: "Next.js Router",
        builtin: true  // StateLab provides this mock
      }
    ]
  })
  ```
- [ ] Built-in wrapper mocks:
  - `next/router` — mock `useRouter` with configurable values
  - `next/navigation` — mock `usePathname`, `useSearchParams`, `useRouter`
  - `react-router-dom` — mock `useNavigate`, `useParams`, `useLocation`
- [ ] Wrappers nest in order: first wrapper is outermost
- [ ] Per-component wrapper override in scenario files
- [ ] Dashboard UI: wrappers section in right panel, toggle each on/off

**Edge cases:**
- Wrapper import fails — show error, render component without it
- Wrapper's own props need configuration — show mini prop editor for each wrapper
- Circular dependency between wrapper and component — detect, show error
- Multiple router wrappers configured — warn about conflict
- Wrapper throws during render — ErrorBoundary catches, identify which wrapper crashed
- Next.js App Router vs Pages Router — detect from project structure, use correct mock
- User doesn't configure wrappers but component needs one — detect common errors:
  - `useRouter` without Router → suggest "Add Next.js Router wrapper"
  - `useTheme` without Theme → suggest "Configure a Theme wrapper"
  - `useQuery` without QueryClient → suggest "Add React Query wrapper"

### 3.5 — Global State Store

- [ ] Create Zustand store in `@statelab/dashboard`:
  ```ts
  interface StatelabStore {
    // Components
    components: DiscoveredComponent[]
    selectedComponentId: string | null
    selectComponent: (id: string) => void

    // Props
    currentProps: Record<string, unknown>
    updateProp: (name: string, value: unknown) => void
    resetProps: () => void

    // UI
    theme: "light" | "dark" | "system"
    setTheme: (theme: "light" | "dark" | "system") => void
    panelSizes: number[]
    setPanelSizes: (sizes: number[]) => void

    // Console
    consoleEntries: ConsoleEntry[]
    addConsoleEntry: (entry: ConsoleEntry) => void
    clearConsole: () => void

    // Connection
    serverConnected: boolean
    setServerConnected: (connected: boolean) => void
  }
  ```
- [ ] Persist relevant state slices to `localStorage`
- [ ] DevTools integration: Zustand devtools middleware for debugging

**Edge cases:**
- Store hydration from stale localStorage — version the stored state, migrate or reset on version mismatch
- Multiple dashboard tabs — each tab has independent store (no cross-tab sync needed)
- Store grows too large (many console entries) — cap arrays, LRU eviction

---

## Definition of Done

- [ ] Selecting a component in sidebar populates props panel with correct prop types
- [ ] Editing a string prop updates the component preview live
- [ ] Boolean toggle, number input, enum dropdown all work correctly
- [ ] Required props are visually marked
- [ ] JSDoc descriptions appear as helper text
- [ ] Function props show call logs in console panel
- [ ] "Reset All" returns props to defaults and component re-renders
- [ ] Provider wrappers can be configured and components render with them
- [ ] Missing provider detection shows a helpful suggestion
- [ ] Next.js router mock works for `useRouter`/`usePathname`
- [ ] Props panel shows loading state while types are being extracted
- [ ] Complex union types show correct editor
- [ ] CI passes with all new tests

---

## Risks

| Risk                                          | Mitigation                                       |
| --------------------------------------------- | ------------------------------------------------ |
| TypeScript Compiler API is slow                | Run in worker thread, cache results aggressively |
| Complex generic types can't be fully resolved  | Fall back to JSON editor with type hint          |
| Provider configuration is too complex for users | Provide auto-detection + one-click setup        |
| Prop serialization breaks for complex values   | Validate serializability, warn on functions      |
| Monaco editor bundle is large                  | Lazy-load only when needed (object/array props)  |
