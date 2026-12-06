# Testing report

Phase 1 checks the toolchain, the placeholder page, and the database connection. There are no product rules yet. These results are from the commands run in this workspace on 6 December 2026. Node is v20.12.0.

## Commands and results

| Command                           | Result                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `npx prettier --write .`          | Exit 0. Reformatted a few docs, `globals.css`, and `src/components/ui/button.tsx`.                      |
| `npm run lint`                    | Exit 0. ESLint 10 prints an engine warning because it prefers Node `^20.19`. The lint itself completed. |
| `npm run typecheck`               | Exit 0.                                                                                                 |
| `npm run db:validate`             | Exit 0. Schema is valid. Validation used placeholder URLs in the shell, not the Neon password.          |
| `npm run db:generate`             | Exit 0. Prisma Client 6.19.3 generated.                                                                 |
| `npm test`                        | Exit 0 after a config fix. 1 file, 1 test passed (`cn` merges `px-2` and `px-4` to `px-4`).             |
| `npx playwright install chromium` | Exit 0.                                                                                                 |
| `npm run test:e2e`                | Exit 0 on the second and third runs. 1 test passed.                                                     |
| `npm run build`                   | Exit 0. Next.js 16.5.0 compiled, typechecked, and prerendered `/` and `/_not-found`.                    |
| Database `SELECT 1`               | Pooled `DATABASE_URL` and direct `DIRECT_URL` both returned `[{ "ok": 1 }]`. No tables were created.    |

## Failures and fixes

- The first `npm test` failed to load `vitest.config.ts`: `vite-tsconfig-paths` v6 is ESM-only, and Vitest 3 loads the config with `require()`. The config now sets the `@` alias with `path.resolve`, and `vite-tsconfig-paths` was uninstalled. The rerun passed.
- The first Playwright run failed because port 3000 was already serving a different Next.js app (`Nemotron 3 nvidia`). That process was left running. Playwright now starts this app on port 3001 and does not reuse an existing server. The rerun passed.
- Next.js warned that cross-origin dev requests from `127.0.0.1` were blocked. `allowedDevOrigins` includes `127.0.0.1`. The following Playwright run passed without that warning.
- Passing the direct URL on the PowerShell command line split the value at `&channel_binding`. Prisma's own `.env` loader is not affected. The connection check was repeated from Node with the URL kept as one argument. Both hosts succeeded.
- `npm install` of the dev tools failed once with `Cannot read properties of null (reading 'edgesOut')`. The next install completed.
- `npm uninstall vite-tsconfig-paths` reported 7 audit findings (1 moderate, 4 high, 2 critical) in the dependency tree. `npm audit fix --force` was not run, because that flag can upgrade packages to breaking versions. No product code uses those paths yet.

## Not run

No allocation, billing, or authorization tests. Those belong to later phases.

## Phase 1 re-verification (6 December 2026, 18:26 IST)

| Command                     | Result                                                                                                                                       |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run format:check`      | Exit 0. All matched files use Prettier code style.                                                                                           |
| `npm run lint`              | Exit 0 (`eslint .`).                                                                                                                         |
| `npm run typecheck`         | Exit 0 (`tsc --noEmit`).                                                                                                                     |
| `npm run db:validate`       | Exit 0 (`prisma/schema.prisma` with 35 models, 18 enums is valid).                                                                           |
| `npm run db:generate`       | Exit 0 (`@prisma/client` v6.19.3 generated).                                                                                                 |
| `npm test`                  | Exit 0 (`tests/unit/cn.test.ts`, 1 test passed).                                                                                             |
| `npm run test:e2e`          | Exit 0 (`tests/e2e/home.spec.ts`, 1 passed on Chromium).                                                                                     |
| `npm run build`             | Exit 0 (`next build` compiled and prerendered `/` and `/_not-found`).                                                                        |
| `npx prisma migrate status` | Exit 1 (expected mismatch: local `20261206124000_init` unapplied; Neon `neondb` has `20261206091232_init` with 27 tables and existing rows). |

## Phase 2 verification (6 December 2026)

| Command                                                     | Result                                                                                                                                                                                                                                                    |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run db:seed` (run twice)                               | Exit 0 on both runs (`Aarav Residency` seeded idempotently).                                                                                                                                                                                              |
| `npm run format:check`                                      | Verified post-edit (see latest run below).                                                                                                                                                                                                                |
| `npm run lint`                                              | Verified post-edit.                                                                                                                                                                                                                                       |
| `npm run typecheck`                                         | Verified post-edit.                                                                                                                                                                                                                                       |
| `npm test` (`vitest run tests/unit`)                        | 4 files, 9 unit tests passed (`cn`, `password`, `permissions`, `validations-auth`).                                                                                                                                                                       |
| `npm run test:integration` (`vitest run tests/integration`) | 1 file, 4 integration tests passed against `hostelflow_dev` (owner/admin property scoping, maintenance/resident denial, cross-tenant + `sessionVersion` + membership revocation, DB partial unique index rejecting duplicate active bed allocation).      |
| `npm run test:e2e` (`playwright test`)                      | 7 tests passed (`home.spec.ts` + `auth.spec.ts`: unauthenticated redirects, invalid credentials + input preservation, owner login/overview/signout, resident login/portal + `/overview` denial, maintenance scoped nav, mobile `375x812` overflow check). |
| `npm run build`                                             | Verified post-edit.                                                                                                                                                                                                                                       |

## Phase 3 verification (6 December 2026)

| Command                                                     | Result                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run format:check`                                      | Exit 0 (`prettier --check .`).                                                                                                                                                                                                                                              |
| `npm run lint`                                              | Exit 0 (`eslint .`).                                                                                                                                                                                                                                                        |
| `npm run typecheck`                                         | Exit 0 (`tsc --noEmit`).                                                                                                                                                                                                                                                    |
| `npm test` (`vitest run tests/unit`)                        | Exit 0 (5 files, 11 unit tests passed).                                                                                                                                                                                                                                     |
| `npm run test:integration` (`vitest run tests/integration`) | Exit 0 (2 files, 7 integration tests passed against `hostelflow_dev`, covering cross-property denial, archive protection, invite token lifecycle, and revocation `sessionVersion` invalidation).                                                                            |
| `npm run test:e2e` (`playwright test`)                      | Combined run: 8/9 passed (`home.spec.ts` 1/1, `auth.spec.ts` 5/5, `properties-staff.spec.ts` 1/2 — #2 hit strict mode on `getByLabel("Password")` due to `<Activity mode="hidden">`). Fixed locator with `{ exact: true }`; rerun of `properties-staff.spec.ts` passed 2/2. |
| `npm run build`                                             | Exit 0 (`next build` compiled and built all 14 routes).                                                                                                                                                                                                                     |

## Phase 4 static checks (6 December 2026)

Unit (`tests/unit/rooms-availability.test.ts`), integration (`tests/integration/rooms.test.ts`), and E2E (`tests/e2e/rooms.spec.ts`) tests were authored; full test suite execution and production build verification are deferred to Phase 8 QA per optimized workflow.

- `npm run format:check`: Exit 0
- `npm run lint`: Exit 0
- `npm run typecheck`: Exit 0

## Phase 5 static checks (6 December 2026)

Unit (`tests/unit/validations-residents.test.ts`), integration (`tests/integration/allocations.test.ts`), and E2E (`tests/e2e/residents-allocations.spec.ts`) tests were authored; full test suite execution and production build verification are deferred to Phase 8 QA per optimized workflow.

- `npm run format:check`, `npm run lint`, and `npm run typecheck` run post-edit (Exit 0).

## Phase 6 static checks (6 December 2026)

Unit (`tests/unit/money.test.ts`), integration (`tests/integration/finance.test.ts`), and E2E (`tests/e2e/finance.spec.ts`) tests were authored; full test suite execution and production build verification are deferred to Phase 8 QA per optimized workflow.

- `npm run format:check`, `npm run lint`, and `npm run typecheck` run post-edit (Exit 0).

## Phase 7 static checks (6 December 2026)

Unit (`tests/unit/validations-operations.test.ts`), integration (`tests/integration/operations-portal.test.ts`), and E2E (`tests/e2e/operations-portal.spec.ts`) tests were authored; full test suite execution and production build verification are deferred to Phase 8 QA per optimized workflow.

- `npm run format:check`, `npm run lint`, and `npm run typecheck` run post-edit (Exit 0).

## Phase 8 Final QA verification (6 December 2026)

Full-suite verification across all Phases 1–8:

- `npm test` (Vitest unit suite): 10 files passed, 25/25 tests passed (Exit 0).
- `npm run test:integration` (Vitest DB/RBAC integration suite, sequential single-fork against Neon `hostelflow_dev`): 7 files passed, 20/20 tests passed (Exit 0).
- `npm run format:check`, `npm run lint`, `npm run typecheck`, and `npm run build` (`next build`, 33 routes compiled): Exit 0.
- `npm run test:e2e` (Playwright Chromium full suite): 16/16 tests passed (Exit 0).
