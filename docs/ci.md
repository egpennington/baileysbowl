# CI/CD (PL Dev Team — Lite)

`.github/workflows/ci.yml` runs on every PR to `main` and every push to `main`. Netlify still builds and deploys from Git: deploy previews for PRs, production from `main`.

| Job | What it does | Blocks merge |
|---|---|---|
| **Lint, test, build** | `npm ci --ignore-scripts`, ESLint, `npm test` (mocked API), build with fake sentinel secrets, then fails if any sentinel or credential marker appears in `dist/` | Yes |
| **Secret scan** | gitleaks (pinned version, SHA-256 verified) over the full git history, values redacted | Yes |
| **Dependency audit** | `npm audit --omit=dev --audit-level=high` | Yes, on **production** high/critical |
| | `npm audit` (all deps) | No: shown as a warning and in the job summary |

**Rules:** no real credentials in CI; no billable API calls (tests use mocks and injected `fetch`); `permissions: contents: read`; actions pinned to full commit SHAs; checkout without persisted credentials; `pull_request` only (never `pull_request_target`).

## Vulnerability policy

- **Production, critical/high:** block. Fix before merge.
- **Production, moderate/low:** don't block. Fix in the next maintenance PR.
- **Dev-only, any severity:** don't block, but the warning stays visible. Run `npm audit fix` (never `--force`) in a dedicated PR. Treat dev-tool advisories that affect CI or local dev servers as high priority.

## Manual settings (not in code)

**GitHub → Settings → Rules → Rulesets → New branch ruleset** (target `main`, enforcement *Active*):
- Require a pull request before merging (approvals: 0 for a solo maintainer, since you can't approve your own PR; raise to 1 when another reviewer joins)
- Require status checks to pass: `Lint, test, build`, `Secret scan`, `Dependency audit`; require branches to be up to date
- Block force pushes; restrict deletions

**GitHub → Settings → Advanced Security:** enable Secret scanning and Push protection (free for public repos), and Dependabot alerts.

**GitHub → Settings → Actions → General:** workflow permissions *Read repository contents*; require approval for fork PR workflows from outside collaborators; require actions to be pinned to a full-length commit SHA.

**Netlify → Environment variables:** `ANTHROPIC_API_KEY`, `APP_PASSCODE` and `SESSION_SECRET`, scope **Functions**, deploy context **Production only**, so deploy previews get no credentials and return 503. Never use a `VITE_` prefix for secrets. For a public repo, set the sensitive-variable policy for fork PRs to require approval.

## Reusing for another PL Lite project

Copy `ci.yml` and adjust `NODE_VERSION`, the sentinel variable names, and the dist markers in the scan step. Keep the SHA pins and update them deliberately.
