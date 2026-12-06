# Development phases

Each phase is independently reviewable. Work stops until the current phase is approved. Nothing is committed or pushed unless requested.

| Phase | Objective                                                                                                        | Status                                              |
| ----- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| 1     | Next.js, TypeScript, Tailwind, shadcn, Prisma, Vitest, Playwright, folder skeleton, docs                         | Committed (`063103f`)                               |
| 2     | `hostelflow_dev` isolation, schema refinements & migration, demo seed, Auth.js (JWT + DB `sessionVersion`), RBAC | Committed (`972f9db`)                               |
| 3     | Organization, properties, buildings, floors, staff invite and revoke                                             | Committed (`d85a2b4`)                               |
| 4     | Room types, rooms, beds, occupancy board                                                                         | Implemented, checked (tests deferred to Phase 8 QA) |
| 5     | Residents, allocation, check-in, transfer                                                                        | Not started                                         |
| 6     | Invoices, payments, ledger, expenses, checkout and refunds                                                       | Not started                                         |
| 7     | Tickets, announcements, resident portal                                                                          | Not started                                         |
| 8     | Dashboard from database queries, CSV export, deployment docs                                                     | Not started                                         |

## Phase 4 acceptance

- Room types, rooms, and beds CRUD scoped to authorized properties (`rooms:write` for `OWNER`/`ADMINISTRATOR`; `rooms:read` read-only for `ACCOUNTANT`/`MAINTENANCE`).
- Organization `bedQuota` enforced inside bed/room creation transactions.
- `BedAllocation` (`ACTIVE`/`RESERVED`) drives occupancy, while `Bed.status` (`MAINTENANCE`) independently blocks beds from sellable vacancy.
- Unit, integration, and E2E tests written (`rooms-availability.test.ts`, `rooms.test.ts`, `rooms.spec.ts`); full test suite execution deferred to Phase 8 QA.

## Suggested commit

Do not run this until it is explicitly requested.

```bash
git add .
git status
git commit -m "feat: implement room and bed inventory"
```
