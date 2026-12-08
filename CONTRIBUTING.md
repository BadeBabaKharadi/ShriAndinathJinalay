# Contributing

## Prerequisites

- Node.js 22 or later
- npm 11 or later

## Local development

Install the project tools once:

```powershell
npm install
npx playwright install chromium
```

Start the static site locally:

```powershell
npm run dev
```

Open the local address printed by Vite (normally `http://127.0.0.1:5173`).

## Mandatory formatting before every commit

Prettier is enforced for changed files at commit and CI time. The pre-commit hook formats and verifies staged supported files; the pre-push hook runs the repository-wide formatting check. The Pages CI workflow independently checks every changed supported file in a PR/push, including application JavaScript under `js/`. GitHub/API commits bypass local hooks, so use the changed-file commands in a shell-capable workspace and treat the CI formatting check as the required merge gate for API-created commits.

Run Prettier on the exact changed-file set before creating each local commit:

```powershell
npm run format:changed
npm run format:changed:check
npm run format:check
```

Review the diff after formatting. Do not commit unless the changed-file check passes. `format:changed` compares the branch with its target base and also includes staged/unstaged edits. For GitHub API commits where a local shell is unavailable, the PR must remain open until the CI changed-file formatting check passes; never state that local formatting commands ran if they did not.

## Required checks

Run all checks before requesting review or deployment:

```powershell
npm run check
```

Individual commands are also available:

- `npm run format:check` — verify formatting
- `npm run lint` — lint test and automation code
- `npm run test:unit` — run unit tests
- `npm run test:links` — find broken local links and assets
- `npm run test:ui` — run browser smoke tests
- `npm run build` — create the clean static artifact used by GitHub Pages

## Safe-change rule

Preserve existing public routes and test them before changing their implementation. New public experiences should be introduced as preview routes until approved for the production home page.
