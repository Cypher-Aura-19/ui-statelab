# Architecture

## Package Structure

```
packages/
├── cli/          # @statelab/cli — The `statelab` CLI binary
├── dashboard/    # @statelab/dashboard — React dashboard UI
├── runtime/      # @statelab/runtime — iframe runtime, MSW setup, scenario execution
└── shared/       # @statelab/shared — Shared types, constants, utilities
```

## Dependency Graph

```
@statelab/cli → @statelab/shared
@statelab/dashboard → @statelab/shared
@statelab/runtime → @statelab/shared
```

No circular dependencies between packages.

## Data Flow (to be filled in Sprint 1)

```
User runs `npx statelab dev`
        │
        ▼
    CLI (cac)
        │
        ├── Loads config (statelab.config.ts / .statelabrc.ts)
        │
        ├── Starts Vite dev server
        │
        └── Opens browser → Dashboard UI
                                │
                    ┌───────────┼───────────┐
                    ▼           ▼           ▼
                Sidebar     Preview     Right Panel
                (comp       Area        (Scenarios)
                 list)
```

## Tooling

- **Monorepo**: pnpm workspaces + Turborepo
- **Language**: TypeScript (ES2022, ESM)
- **Bundling**: tsup (ESM output)
- **Linting**: ESLint 9 (flat config) + Prettier 3
- **Testing**: Vitest
- **CI**: GitHub Actions
