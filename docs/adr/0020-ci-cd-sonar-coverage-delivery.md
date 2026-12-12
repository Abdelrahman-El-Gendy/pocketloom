# 0020. Sonar, coverage and delivery pipeline

Status: Accepted

**Context.** CI only compiled, linted and tested. There was no static analysis, no coverage number, no automatic dependency or security scanning, and no way to get a runnable build out of the repository. The repository is public, which makes SonarCloud, CodeQL and unlimited Actions minutes free.

**Decision.**

- **SonarCloud** analyses every push to `main` and `dev` and every pull request (`.github/workflows/sonar.yml`, `sonar-project.properties`). The scan runs only when the `SONAR_TOKEN` secret exists, so forks and Dependabot pull requests (which get no secrets) still run the tests. The quality gate is waited for. It becomes a required check only after it has passed once.
- **Coverage** uses `@vitest/coverage-v8`, pinned to the same version as `vitest` (5.1.2), added as a root dev dependency. `pnpm test:coverage` runs the existing unit tests with an LCOV reporter in every package; `pnpm coverage:merge` joins the reports into `coverage/lcov.info` with repository-relative paths, which is what Sonar reads. Browser tests and the Kotlin companion are not part of the coverage figure.
- **Security checks** need no secrets: CodeQL for TypeScript and Kotlin, Dependabot (npm, Gradle, Actions, Docker) and a dependency review on pull requests.
- **Delivery** needs no hosting account. Every merge to `main` builds the API server image and pushes it to GitHub's container registry (GHCR); pull requests build it without pushing, so a broken Dockerfile fails before merge. A version tag (`v*`) publishes a GitHub Release with the web editor build and the companion Android debug APK, and tags the image with the version.
- Third-party actions are pinned to a version tag; GitHub's own and Docker's official actions are used where they exist, and releases use the `gh` CLI instead of another action.

**Consequences.** One new npm dependency (`@vitest/coverage-v8`) and the Sonar, Docker and CodeQL actions. The API image runs TypeScript through `tsx`, like `pnpm start`, so it keeps `tsx` installed. Deploying to a host (secrets, a database, DNS) is not covered and would be a separate decision. Release APKs are debug-signed: store-ready signing needs a keystore secret that is not set up.
