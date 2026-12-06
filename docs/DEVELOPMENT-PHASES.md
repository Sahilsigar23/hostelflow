# Development phases

Each phase is independently reviewable. Work stops until the current phase is approved. Nothing is committed or pushed unless requested.

| Phase | Objective                                                                                                 | Status                                                                                      |
| ----- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 1     | Next.js, TypeScript, Tailwind, shadcn, Prisma, Vitest, Playwright, folder skeleton, docs                  | Verified, awaiting commit approval                                                          |
| 2     | Neon reconciliation, schema refinements & migration, demo seed, Auth.js (JWT + DB `sessionVersion`), RBAC | Not started (pre-drafted `schema.prisma` + unapplied `20261206124000_init` present locally) |
| 3     | Organization, properties, buildings, floors, staff invite and revoke                                      | Not started                                                                                 |
| 4     | Room types, rooms, beds, occupancy board                                                                  | Not started                                                                                 |
| 5     | Residents, allocation, check-in, transfer                                                                 | Not started                                                                                 |
| 6     | Invoices, payments, ledger, expenses, checkout and refunds                                                | Not started                                                                                 |
| 7     | Tickets, announcements, resident portal                                                                   | Not started                                                                                 |
| 8     | Dashboard from database queries, CSV export, deployment docs                                              | Not started                                                                                 |

## Phase 1 acceptance

- `npm run build` succeeds.
- `npm run lint` and `npm run typecheck` succeed.
- `npm test` passes.
- The home page shows HostelFlow and "Setup in progress".
- No `.env` file and no secrets are in the tree.
- No product feature is implemented.

## Suggested commit

Do not run this until it is explicitly requested.

```bash
git add .
git status
git commit -m "chore: initialize Next.js application and tooling"
```
