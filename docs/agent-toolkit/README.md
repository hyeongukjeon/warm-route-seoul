# AWS Agent Toolkit: how the Amplify skill was used

This project is built with Claude Code and the `aws-amplify` skill from the AWS Agent Toolkit.
This page records what was installed and what the skill was used for. Account numbers are masked.

## Install

- 2026-12-27, AWS CLI 2.44.8 on Windows 11
- Command: `aws agent-toolkit add-skill --skill-name aws-amplify --region us-east-1`
  (the catalog only answers in us-east-1; the app itself runs in ap-southeast-2)
- Installed version: `aws-amplify` v3
- Screen capture: [01-skill-install.png](01-skill-install.png)

## Usage log

| Date | Task | Skill references read | What came from the skill |
|---|---|---|---|
| 2026-12-27 | Empty app, first DB function, first preview deploy | `getting-started`, `backend-start`, `backend-deploy`, `deployment-ci-cd`, `backend-migrations-create`, `backend-auth-grants-rls`, `backend-auth-keys`, `backend-endpoint`, `backend-sdk-client`, `backend-page-with-login`, `core-app` | `local init --type fullstack` without Docker, the Vite `define` block for the backend URL and key, the migration file with `set search_path = ''` and an explicit `grant execute`, and `deploy --prebuilt` so the build does not use the free compute allowance |
| 2026-12-27 | Shelter tables, the opening-hours function, data loading, three more preview deploys | `backend-migrations-create`, `backend-auth-grants-rls`, `backend-sdk-client`, `backend-deploy` | One migration that creates the tables together with their grants, row level security and read-only policies, one JSON answer from a database function because a read stops at 1,000 rows, and a signed-in-to-AWS loader so no write key exists in the browser |
| 2026-12-27 | Page for a parent (large type, link, print) and one more preview deploy | none new | The same `deploy --prebuilt` steps and the rule to wait for a person before production. The page itself needed no backend change |
| 2026-12-27 | Citywide gap map, 176 more remarks turned into opening rules, data reloaded, two more preview deploys | none new | `deploy --prebuilt` again. The new hours fit the existing tables, so no migration was needed, and the map asks the same `open_shelters` function as the planner |
| 2026-12-28 | Long place names shown in full on the parent's page, on paper and on the map, and one more preview deploy | none new | `deploy --prebuilt` again, with no environment named so it goes to preview. The deploy itself reported that no migration was needed |
| 2026-12-28 | First production deploy, after a person said yes to it | `backend-deploy`, `backend-environments`, `deployment-ci-cd` | `deploy --prebuilt -e production`, and the fact that production starts with an empty database: its own load, its own build with its own backend address, then a second deploy. All 404,960 answers were compared again with production |

Command output of the first deploy: [02-first-deploy.log](02-first-deploy.log)
