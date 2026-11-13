# MVP acceptance checklist (PRD section 18)

Each acceptance criterion from the PRD, and the automated tests that prove it. GitHub runs all of them on every push, so a green tick means every line below passed.

| # | PRD acceptance criterion | Proved by |
| --- | --- | --- |
| 1 | A valid card scan records a check-in or check-out and shows the correct student within 2 seconds. | `e2e/gate.spec.ts` "a card checks in … checks out and comes back in"; `e2e/queue.spec.ts` measures every one of 100 scans (each under 2 seconds); `supabase/tests/08_gate.test.sql` |
| 2 | Late arrivals are tagged using the school's configured start time. | `e2e/gate.spec.ts` (the "Late" tag); `08_gate.test.sql` (late time, no grace, Friday closing) |
| 3 | Parents receive the correct message for each event, with delivery status tracked. | `e2e/messages.spec.ts` "a scan sends the parent a message, which arrives on their practice phone" and "Wardwise tries 3 times and then sends an SMS instead"; `09_messages.test.sql` (practice mode only) |
| 4 | Invalid, disabled, and cross-school cards are rejected with clear messages. | `e2e/gate.spec.ts` "unknown, other-school and blocked cards are refused in plain words"; `08_gate.test.sql` |
| 5 | A duplicate scan within the configured window is ignored. | `e2e/gate.spec.ts` ("Already scanned"; two lanes at the same moment record once); `08_gate.test.sql` |
| 6 | Manual check-in requires a reason and appears in the audit log. | `e2e/gate.spec.ts` "a manual check-in needs a reason and goes in the audit log"; `08_gate.test.sql` |
| 7 | A user at one school can never see another school's data. | `00_guard_school_separation.test.sql` (every table has `school_id` and row-level security); `02_separation_matrix.test.sql` (every table, every role); separation checks in each stage's tests |
| 8 | The daily attendance report matches the raw scan events. | `10_attendance.test.sql` "The report matches the raw gate records"; `e2e/attendance.spec.ts` (class report and downloads) |
| 9 | Gate officers complete a full queue test of 100 students without confusion. | `e2e/queue.spec.ts`: 100 students through one gate on a 360px phone in under 10 minutes, none lost or doubled. **The human part** (real gate officers, "without confusion") is done at the Samdeb pilot with `docs/QUEUE-TEST.md`. |

## Other PRD test types

| PRD test type | Where |
| --- | --- |
| Automated tests for scan logic, permissions, notifications and report calculations | `supabase/tests/`, `src/lib/*.test.ts`, `e2e/` |
| Load test simulating the morning rush | `scripts/load-test.mjs` (run by hand: `npm run test:load`) |
| Security review focused on access control and data separation | Stage 10 review, recorded in `docs/DECISIONS.md` |
| Real-device testing, user acceptance testing | The Samdeb pilot (Stage 11) |
