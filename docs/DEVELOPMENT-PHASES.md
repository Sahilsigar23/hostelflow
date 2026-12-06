# Development phases

Each phase is independently reviewable. Work stops until the current phase is approved. Nothing is committed or pushed unless requested.

| Phase | Objective                                                                                                        | Status                                 |
| ----- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| 1     | Next.js, TypeScript, Tailwind, shadcn, Prisma, Vitest, Playwright, folder skeleton, docs                         | Committed (`063103f`)                  |
| 2     | `hostelflow_dev` isolation, schema refinements & migration, demo seed, Auth.js (JWT + DB `sessionVersion`), RBAC | Committed (`972f9db`)                  |
| 3     | Organization, properties, buildings, floors, staff invite and revoke                                             | Implemented, verified, awaiting review |
| 4     | Room types, rooms, beds, occupancy board                                                                         | Not started                            |
| 5     | Residents, allocation, check-in, transfer                                                                        | Not started                            |
| 6     | Invoices, payments, ledger, expenses, checkout and refunds                                                       | Not started                            |
| 7     | Tickets, announcements, resident portal                                                                          | Not started                            |
| 8     | Dashboard from database queries, CSV export, deployment docs                                                     | Not started                            |

## Phase 3 acceptance

- Organization settings (`/settings`) restricted to `OWNER`, displaying plan tier, bed quota usage, and recent audit trail.
- Properties (`/properties`, `/properties/[id]`) enforce `property:manage` and `PropertyAssignment` scope, support buildings/floors creation and renaming, and block soft-archival if open `BedAllocation` records exist.
- Staff (`/staff`, `/invite/[token]`) supports SHA-256 hashed invitation links, single-use acceptance, property-scoped access updates, and revocation (`REVOKED` + `sessionVersion` increment).
- Unit, integration, Playwright E2E, lint, typecheck, and `next build` checks pass.

## Suggested commit

Do not run this until it is explicitly requested.

```bash
git add .
git status
git commit -m "feat: add organization and property management"
```
