# The test rig (V206)
(c) 2026 Peter Birchley. All rights reserved.

The real app in Chrome, signed in as made-up people, against a real Postgres with the real
`supabase/schema.sql`. It found V206's faults (R112, 5A: kept so each release can have the same run).
Never point it at the live or the test project: it is its own database on one computer.

Needs: Postgres 16, PostgREST 12, Node, Playwright with Chrome. Moved here from Claude's workspace, so
paths near the top of each file may need setting. Run again for V207 from a copy of this folder:
`npm i pg` beside it, Postgres on port 5544 with its socket in /tmp, `postgrest` on the PATH, and lib.js's R set to the app's folder.

1. A database: `stub.sql` (stands in for Supabase's sign-in and storage), then `schema.sql` without its
   two `create extension` lines, then `people.sql`.
2. `node gate.js <database> <port>`: the gateway the app talks to.
3. `node seed.js`: fills it through the app itself and keeps each person's signed-in state (`seedstate/`).
4. `runcrawl.sh <database> <port> <who> <w> <h> [dark] [large]`: presses every button it finds.
5. `pat.js`: a remote control, for somebody (or an agent) working through whole jobs.
6. `v206-check.js`: V206's faults replayed. `v206-scenarios.sql`: its database rules, person by person.

7. `v207-check.js [names]`: V207's fixes looked at, with pictures in `shots/` (gate on 9100).

8. `v208-scenarios.sql`: V208's counting, case by case (after step 1; every line must start ok).
9. `v217-scenarios.sql`: V217's five faults, case by case (after step 1; every line must start ok).

Owner Peter, Engineer Eddie, Team leader Tom, Office Una, Mo (engineer with his own paid business), Sam
(sole trader), and one whose plan has ended.

10. `v219-scenarios.sql`: a new team's client list (after step 1; every line must start ok).
11. `v227-scenarios.sql`: the error report (after step 1; every line must start ok).
12. `tut.js <who> <w> <h> [dark] [large]`: every tutorial that person is offered, step by step (gate on 9800).
13. `back.js <state> <w> <h>`: every link that opens a page, by a real tap, then its own Back (gate on 9200).
    `h.js`: tap / fill / see, for writing a journey. `look/kit.js`: a page measured for words cut off or off the side.
