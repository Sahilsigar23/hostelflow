# Development phases

Each phase is independently reviewable. Work stops until the current phase is approved. Nothing is committed or pushed unless requested.

| Phase | Objective                                                                                                        | Status                                 |
| ----- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 1     | Next.js, TypeScript, Tailwind, shadcn, Prisma, Vitest, Playwright, folder skeleton, docs                         | Committed (`063103f`)                  |
| 2     | `hostelflow_dev` isolation, schema refinements & migration, demo seed, Auth.js (JWT + DB `sessionVersion`), RBAC | Implemented, verified, awaiting review |
| 3     | Organization, properties, buildings, floors, staff invite and revoke                                             | Not started                            |
| 4     | Room types, rooms, beds, occupancy board                                                                         | Not started                            |
| 5     | Residents, allocation, check-in, transfer                                                                        | Not started                            |
| 6     | Invoices, payments, ledger, expenses, checkout and refunds                                                       | Not started                            |
| 7     | Tickets, announcements, resident portal                                                                          | Not started                            |
| 8     | Dashboard from database queries, CSV export, deployment docs                                                     | Not started                            |

## Phase 2 acceptance

- Isolated `hostelflow_dev` database migrated (`20261206124000_init` and `20261206184000_phase2_refinements_and_constraints`) with `neondb` left untouched.
- `npm run db:seed` runs idempotently.
- Unauthenticated access to `/overview` and `/portal` redirects to `/login`.
- Server-side RBAC, cross-tenant, cross-property, resident isolation, and `sessionVersion` revocation pass integration and E2E tests.
- `npm run format:check`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:integration`, `npm run test:e2e`, and `npm run build` succeed.

## Suggested commit

Do not run this until it is explicitly requested.

```bash
git add .
git status
git commit -m "feat: implement authentication and role permissions"
```
