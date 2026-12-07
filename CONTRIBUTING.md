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

Prettier is enforced at save, commit and push time. Install the recommended `Prettier - Code formatter` VS Code extension when prompted. Save formats the current file automatically. The installed pre-commit hook formats staged supported files; the pre-push hook runs the complete read-only formatting check and blocks a push if anything is unformatted. GitHub/API-based commits bypass local hooks, so AI agents and web-based edits must explicitly run `npm run format` and `npm run format:check` before each commit.

Run Prettier before creating each commit:

```powershell
npm run format
npm run format:check
```

Review the formatted diff, then commit only when `format:check` passes. The repository installs a pre-commit hook through `npm install` / `npm ci` that formats staged files as an additional safeguard. Do not rely on that hook alone: GitHub web/API commits and some AI coding workflows can bypass local hooks, so the explicit commands above are required for every commit.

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
