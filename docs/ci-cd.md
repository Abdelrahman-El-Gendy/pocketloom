# CI/CD

Everything runs on GitHub Actions. The repository is public, so minutes are free. Decisions: ADR 0020. The branch flow (`dev` to `main`) is in `docs/PHASES.md`, "Shipping".

## What runs when

| Workflow                | Runs on                             | What it does                                                                                                                                           |
| ----------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ci.yml`                | push to `main`/`dev`, pull requests | typecheck, lint, boundaries, unit tests, build, golden files, Playwright (2 shards), companion Gradle + iOS compile, generated Android and iOS samples |
| `promote.yml`           | push to `dev`                       | opens the pull request into `main` and turns on auto-merge                                                                                             |
| `sonar.yml`             | push to `main`/`dev`, pull requests | unit tests with coverage, then SonarCloud analysis and quality gate (skipped until `SONAR_TOKEN` exists)                                               |
| `codeql.yml`            | push, pull requests, weekly         | CodeQL for TypeScript and Kotlin                                                                                                                       |
| `dependency-review.yml` | pull requests                       | fails on a newly added dependency with a high-severity vulnerability                                                                                   |
| `publish.yml`           | push, pull requests                 | builds the API image; pushes it to GHCR from `main` and on version tags                                                                                |
| `release.yml`           | version tags `v*`                   | GitHub Release with the web editor build and the Android debug APK                                                                                     |
| Dependabot              | weekly                              | update pull requests into `dev` (npm, Gradle, Actions, Docker)                                                                                         |

`main` merges only when the required checks pass (`checks`, `e2e (1)`, `e2e (2)`, `companion`, `generated-sample`, `generated-ios`).

## One-time setup you do

**SonarCloud** (the scan is skipped until this is done):

1. Sign in at sonarcloud.io with GitHub and import `pocketloom`. Note the organization key and project key it shows; if they differ from `sonar.organization` and `sonar.projectKey` in `sonar-project.properties`, edit that file.
2. In the project's Administration, Analysis Method, turn off Automatic Analysis (it conflicts with the CI scan).
3. Create a token (My Account, Security) and add it as a repository secret without pasting it anywhere else: `gh secret set SONAR_TOKEN` (it prompts for the value).
4. After the first green Sonar run, make it required: add the `sonar` check to branch protection on `main`.

**Container registry.** The first image push creates a private package. To let others pull it, open the package on GitHub, Package settings, Change visibility.

**Web build API address.** The web editor reads its API address at build time. Set a repository variable `VITE_API_URL` (Settings, Variables) for releases; without it the build points at `http://localhost:8081`.

## Everyday use

- Coverage locally: `pnpm test:coverage` then `pnpm coverage:merge` (writes `coverage/lcov.info`).
- Run the API image: `docker run --rm -p 8081:8081 --env-file apps/server/.env ghcr.io/abdelrahman-el-gendy/pocketloom-server:latest` (it needs reachable Postgres and Redis; migrations run at start).
- Cut a release from `main`: `git tag v0.1.0 && git push origin v0.1.0`. The workflow refuses tags that are not on `main`.

## Limits

- Nothing deploys to a host. That needs a hosting choice, accounts and secrets.
- The Android APK is debug-signed. A store build needs a keystore kept as a repository secret.
- iOS is built in CI but not distributed (needs Apple signing).
