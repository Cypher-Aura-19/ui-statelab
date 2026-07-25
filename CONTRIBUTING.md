# Contributing to StateLab

## Getting Started

1. **Clone the repo:**

   ```bash
   git clone https://github.com/Cypher-Aura-19/ui-statelab.git
   cd ui-statelab
   ```

2. **Install dependencies:**

   ```bash
   corepack enable  # if pnpm isn't available
   pnpm install
   ```

3. **Build all packages:**

   ```bash
   pnpm turbo build
   ```

4. **Run tests:**

   ```bash
   pnpm turbo test
   ```

5. **Run linting:**

   ```bash
   pnpm turbo lint
   ```

6. **Type check:**

   ```bash
   pnpm turbo typecheck
   ```

## Development Workflow

- Each sprint lives on its own branch (`sprint-N`), merged into `main` when complete.
- Run `pnpm turbo dev` to start the development server for StateLab itself.
- Add a changeset for any user-facing change: `pnpm changeset add`

## Pull Request Process

1. Create a branch from `main` (or the relevant sprint branch).
2. Make your changes.
3. Run `pnpm turbo lint && pnpm turbo typecheck && pnpm turbo test` to verify.
4. Open a PR against `main`.
5. CI must pass before merging.

## Release Process

Releases are handled via Changesets and GitHub Actions:

1. `pnpm changeset add` — describe your changes.
2. `pnpm changeset version` — bump versions and update changelogs.
3. Commit and push. Tag the release commit with `vX.Y.Z`.
4. CI publishes to npm automatically.

## Code Style

- TypeScript strict mode everywhere.
- No `any` — use `unknown` and narrow.
- Prefer explicit return types on public APIs.
- Follow existing patterns in the file you're editing.
