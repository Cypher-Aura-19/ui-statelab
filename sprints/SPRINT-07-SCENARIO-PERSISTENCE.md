# Sprint 7 — Scenario Persistence & File Management

| Field           | Value                          |
| --------------- | ------------------------------ |
| Sprint          | 7                              |
| Duration        | 1.5 weeks                     |
| Goal            | Scenarios are saved as `.state.ts` files in the user's repo, can be loaded, edited, deleted, shared via Git, and managed through the dashboard |
| Status          | [ ] Not Started                |
| Depends On      | Sprint 4 (Scenario Engine)     |
| Blocks          | Sprint 8, Sprint 9             |

---

## Objective

Scenarios are currently ephemeral — they exist only in the dashboard's memory. This sprint makes them persistent. Developers can save a scenario, and it becomes a `.state.ts` file inside the `statelab/` directory in their project. These files are TypeScript, type-checked, version-controlled, and shareable with the team via Git. The dashboard also gains full CRUD management for scenarios.

---

## Tech Stack Used This Sprint

| Layer                | Choice                     | Why                                                   |
| -------------------- | -------------------------- | ----------------------------------------------------- |
| File Serialization   | TypeScript AST printer     | Write valid TS files with proper types                |
| File Watching        | `chokidar` (existing)      | Reuse from Sprint 2, detect external edits            |
| Schema Validation    | Zod                        | Validate scenario files on load                       |
| Template Engine      | Custom string templates    | Generate `.state.ts` from scenario objects            |
| Diff View            | Custom (simple diff) or `diff` | Show changes when scenario file is edited externally |

---

## Tasks

### 7.1 — Scenario File Schema & Directory Structure

- [ ] Define the `.state.ts` file format in `@statelab/shared`:

  ```ts
  // statelab/OrdersPage/api-error.state.ts
  import { defineScenario } from '@statelab/runtime'

  export default defineScenario({
    name: "API Error",
    description: "Tests error handling when /api/orders returns 500",
    componentId: "src/pages/OrdersPage.tsx",
    viewport: { width: 320, height: 568 },
    theme: "light",
    tags: ["error", "retry"],
    steps: [
      {
        type: "mock-response",
        request: { method: "GET", url: "/api/orders", urlMatch: "exact" },
        response: { status: 500, headers: {}, body: { error: "Internal server error" }, delay: 0 },
        times: 1 as const,
      },
      {
        type: "mock-response",
        request: { method: "GET", url: "/api/orders", urlMatch: "exact" },
        response: { status: 200, headers: {}, body: [{ id: 1, name: "Sample Order" }], delay: 0 },
        times: "infinite" as const,
      },
    ],
    props: {
      showHeader: true,
    },
  })
  ```

- [ ] File naming convention:
  - `kebab-case.state.ts` — auto-generated from scenario name
  - "API Error" → `api-error.state.ts`
  - "Loading State (Dark)" → `loading-state-dark.state.ts`
- [ ] Collision handling: if `api-error.state.ts` already exists, append number: `api-error-2.state.ts`
- [ ] Directory structure mirrors component file structure:
  ```
  statelab/
    Components/
      Button/
        success.state.ts
        loading.state.ts
    Pages/
      OrdersPage/
        api-error.state.ts
        empty.state.ts
        success.state.ts
    Features/
      Checkout/
        loading.state.ts
  ```
- [ ] Export `defineScenario` helper from `@statelab/runtime` for autocomplete and type safety

**Edge cases:**
- Scenario file deleted via file explorer while dashboard is open — detect via chokidar, remove from in-memory list, show warning
- Scenario file edited externally (VS Code) — detect change, reload file, show diff if props/steps changed
- File name contains characters invalid on Windows (`<`, `>`, `:`, `"`, `/`, `\`, `|`, `?`, `*`) — sanitize to dashes and underscores
- File path is too long on Windows (> 255 chars) — warn but still write
- `statelab/` directory doesn't exist — create it on first save
- `.state.ts` file has a syntax error when loading — show parse error, offer to edit or delete
- Component was renamed but scenario still references old path — update component reference automatically, prompt user

### 7.2 — Save Scenario to File

- [ ] "Save" button in scenario editor triggers:
  1. Validate scenario data (all required fields, valid JSON body, valid URL pattern)
  2. Show save dialog:
     ```
     ┌──────────────────────────────────┐
     │ 💾 Save Scenario                 │
     │                                  │
     │ Name: [API Error               ] │
     │ File:  statelab/OrdersPage/       │
     │        api-error.state.ts         │
     │                                  │
     │ [ ] Also save a copy as Playwright test  (Sprint 8)
     │                                  │
     │ [Cancel]  [Save]                 │
     └──────────────────────────────────┘
     ```
  3. Generate TypeScript file content via template
  4. Write file to disk via API: `POST /__statelab/api/scenarios/save`
  5. Server writes file to `scenarioDir` path
  6. Dashboard shows success toast: "Scenario saved to statelab/OrdersPage/api-error.state.ts"
  7. File appears in scenario list

- [ ] Server-side file writer in `@statelab/runtime`:
  ```ts
  interface SaveScenarioResult {
    success: boolean
    filePath: string
    error?: string
  }

  async function saveScenarioFile(scenario: Scenario, filePath: string): Promise<SaveScenarioResult> {
    // 1. Generate TypeScript file content
    // 2. Create directory if not exists
    // 3. Write file with proper encoding
    // 4. Run quick validation (does it parse back correctly?)
    // 5. Return result
  }
  ```

**Edge cases:**
- File is read-only (permissions) — catch write error, show "File is read-only. Save with different name or check permissions."
- Disk is full — catch ENOSPC, show clear message
- Antivirus locking the file — retry once after 500ms, then show error
- Git-tracked file has uncommitted changes — show warning but allow overwrite
- File is open in another editor — most editors handle this fine on Windows; on Mac/Linux, no issue
- `statelab/` is itself a gitignored directory — warn: "Your scenarios won't be committed. Update .gitignore if needed."
- `statelab/` has unstaged changes in git — show badge in UI: "Uncommitted scenario changes"
- Concurrent save (user double-clicks Save) — debounce, deduplicate

### 7.3 — Load Scenarios from Filesystem

- [ ] On dashboard start (or refresh), server scans `scenarioDir`:
  - Walk all `*.state.ts` files recursively
  - Parse and validate each file
  - Build index: `Map<componentId, Scenario[]>`
- [ ] Expose via API: `GET /__statelab/api/scenarios`
  - Returns all scenarios, grouped by component
  - Include file metadata: `lastModified`, `fileSize`, `gitStatus` (tracked/untracked/modified)
- [ ] Exposure API: `GET /__statelab/api/scenarios/:componentId`
  - Returns scenarios for a specific component
- [ ] When component is selected in sidebar, right panel shows its scenarios:
  ```
  ┌─────────────────────────────┐
  │ Scenarios (4)          [+ New] │
  │                             │
  │ ✅ API Error                │
  │ 🔴 Empty Response           │
  │ ⏳ Loading State            │
  │ ✅ Success (default)       │
  └─────────────────────────────┘
  ```
- [ ] Icon/color indicators:
  - ✅ = success scenario (all 2xx responses)
  - 🔴 = error scenario (any 4xx/5xx)
  - ⏳ = loading/delay scenario
  - 📭 = empty data scenario
  - 🔀 = sequence/multi-step scenario
- [ ] Scenario count badge on component in sidebar

**Edge cases:**
- `.state.ts` file has import errors (imports a type that moved) — show error, disable scenario until fixed
- `.state.ts` file references a component that no longer exists — mark as "orphaned", offer to reassign or delete
- Thousands of `.state.ts` files — lazy-load, virtualize list
- Scenario file is empty — skip with warning
- Scenario file exports multiple scenarios — support named exports for multiple scenarios per file
- Symlinked scenario directory — resolve to real path
- `.state.ts` file from a different major version of StateLab — detect version mismatch, offer to migrate

### 7.4 — Scenario CRUD UI

- [ ] Scenario list in right panel (below props editor):
  ```
  ┌─────────────────────────────┐
  │ 📋 Scenarios           [+ New] │
  ├─────────────────────────────┤
  │ 🔍 [Search scenarios...   ] │
  │                             │
  │ ── Error States ──          │
  │ │ 🔴 Server Error         │
  │ │ 🔴 Unauthorized         │
  │ │ 🔴 Rate Limited         │
  │ ── Edge Cases ──            │
  │ │ 📭 Empty Orders         │
  │ │ 🔀 Retry Flow           │
  │ ── Happy Path ──            │
  │ │ ✅ Default Success      │
  │                             │
  │ [+ Quick: Loading] [+ Quick: Empty] [+ Quick: Error]
  └─────────────────────────────┘
  ```
- [ ] Click a scenario → loads it into the editor (right panel switches to editor mode)
- [ ] Right-click or "..." menu on each scenario:
  - ▶ Run
  - ✏ Edit
  - 📋 Duplicate
  - 🏷 Edit Tags
  - 📁 Reveal in File Explorer
  - 📋 Copy Path
  - 🗑 Delete (with confirmation)
- [ ] Delete confirmation dialog:
  ```
  ┌──────────────────────────────┐
  │ Delete "API Error"?          │
  │ This will permanently delete │
  │ statelab/OrdersPage/         │
  │   api-error.state.ts         │
  │                              │
  │ [Cancel]  [Delete File]      │
  └──────────────────────────────┘
  ```
- [ ] Duplicate creates a copy with "(Copy)" suffix
- [ ] Rename scenario updates file name and internal name

**Edge cases:**
- Delete file that's currently running — stop scenario first, then delete
- Delete file that's open in editor — close editor, show "File deleted" toast
- Search no results — "No scenarios match '<query>'. Try a different search term."
- Scenario list is empty for a component — show empty state with quick-create buttons
- Scenario with unsaved changes — show "Unsaved changes" indicator (dot) next to name
- Switching components with unsaved changes — prompt "Save changes before switching?"
- Undo delete — could use trash/recycle bin if available, else warn before permanent delete

### 7.5 — Git Integration Awareness

- [ ] Check if project is a git repository
- [ ] If git, show scenario file git status:
  ```
  📄 api-error.state.ts         ● modified (unstaged)
  📄 empty.state.ts             ✓ committed
  📄 loading.state.ts           ? untracked
  ```
- [ ] Status colors: committed (gray), modified (yellow), untracked (green), deleted (red)
- [ ] "Copy .gitignore snippet" button if `statelab/` is gitignored:
  ```gitignore
  # Uncomment to version-control scenarios:
  # !statelab/
  ```
- [ ] Detect merge conflicts in scenario files — show conflict markers if present, offer to resolve
- [ ] Git add integration: button to `git add` a scenario file

**Edge cases:**
- Project is not a git repo — hide git-related UI entirely
- `.gitignore` doesn't exist — still detect if `statelab/` is tracked via `git check-ignore`
- Large `.state.ts` files (> 100KB) — git handles this fine, but warn about readability
- Binary files in scenario directory — skip, only process `*.state.ts`
- `.gitattributes` with LFS for scenario files — detect and note

### 7.6 — Scenario File Templates & Scaffolding

- [ ] When user clicks "New Scenario" → "From Template", prompt for file path:
  ```
  ┌──────────────────────────────────┐
  │ Create Scenario File             │
  │                                  │
  │ Name: [Orders Loading State    ] │
  │ File:  statelab/OrdersPage/       │
  │        orders-loading.state.ts    │
  │ Template: [Loading State ▼]      │
  │                                  │
  │ [Cancel]  [Create File]          │
  └──────────────────────────────────┘
  ```
- [ ] Scaffold creates a minimal `.state.ts` with the selected template filled in
- [ ] After creation, open the file in the scenario editor
- [ ] "Quick save without opening" — creates file silently, shows toast

**Edge cases:**
- File name too generic ("scenario.state.ts") — warn "Consider a more descriptive name"
- Template generated duplicate — append suffix
- User creates file manually on disk — chokidar picks it up, shows in list

### 7.7 — Watch Scenario Directory

- [ ] Watch `scenarioDir` with same chokidar instance from Sprint 2:
  - `add` → load new scenario file, add to list
  - `change` → reload scenario, show in-place update
  - `unlink` → remove from list, show warning if currently loaded
- [ ] Debounce file changes (300ms) to avoid rapid reloads
- [ ] Push updates to dashboard via WebSocket:
  ```ts
  { type: "scenarios:updated", componentId: string, scenarios: Scenario[] }
  ```
- [ ] When scenario is loaded in editor and file changes externally:
  - Show diff overlay: "File changed externally. Reload? [View Diff] [Reload] [Ignore]"

**Edge cases:**
- File change is from our own save — ignore (don't double-load)
- External change causes parse error — keep old version in memory, show "External edit broke the file" warning
- Directory rename/move — handle batch unlink + add events
- Very rapid file changes (git checkout branch) — batch updates, single reload

---

## Definition of Done

- [ ] Creating and saving a scenario writes a valid `.state.ts` file to disk
- [ ] Saved scenario file can be loaded back into the dashboard after restart
- [ ] Scenario list shows all saved scenarios grouped by component
- [ ] Quick-create scenarios (Loading, Empty, Error) work with one click
- [ ] Scenario duplication, rename, and delete all work and update filesystem
- [ ] External file edits are detected and reloaded
- [ ] Git status of scenario files is shown (tracked, modified, untracked)
- [ ] Delete confirmation dialog works and removes the file
- [ ] Search filters scenarios by name and tags
- [ ] Scenario editor shows unsaved changes indicator
- [ ] All scenario CRUD operations validate data before writing
- [ ] CI passes with all new tests

---

## Risks

| Risk                                          | Mitigation                                        |
| --------------------------------------------- | ------------------------------------------------- |
| File path too long on Windows                 | Warn early, use relative paths                    |
| Concurrent file access from multiple tools    | Debounce watchers, handle write conflicts         |
| User deletes scenario directory externally    | Graceful recovery, recreate on next save          |
| Git merge conflicts in `.state.ts` files      | Detect conflict markers, offer manual resolution  |
| Scenario file format changes across versions   | Version the schema, provide migration path        |