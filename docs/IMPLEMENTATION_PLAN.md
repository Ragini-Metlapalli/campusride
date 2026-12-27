# Implementation Plan

This document sets out the agreed implementation phases, with their dependencies, tasks, and completion criteria, and tracks progress against them. It does not contain time estimates or a schedule.

## How the plan works

- Each phase ends with a working product and builds on the one before. The behaviour is described in [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md), so the tasks here only point to it.
- A phase is done when all its tasks are done, its tests in [TEST_PLAN.md](TEST_PLAN.md) pass, everything built so far has been tested together as described under "At the end of every phase" in [CLAUDE.md](../CLAUDE.md), and the change has been reviewed as described there under "Before every commit or push". Once the site has been deployed for the first time (TASK-8), the main journey is also tried on the deployed site.
- A task is **Not started**, **In progress**, **Implemented, not verified**, **Done**, or **Blocked**. A blocked task waits for a decision that is not approved yet, and so do the tasks that need it. A phase can finish without a blocked task and its tests if nothing else needs them.
- Under **Tests**, "its part of" is used for tests that cover several phases. Each phase runs the part that belongs to it.
- From phase 2 on, each phase also records its scenes for the demo video. The plan for the video is not part of this repository.
- Of the three features that come first in the [future scope](PRODUCT_REQUIREMENTS.md#future-scope), reports belong to phase 5, and travel periods to phase 7. Where sign-in with the college email belongs depends on the answer to [ISSUE-35](KNOWN_ISSUES.md#issue-35-whether-the-college-allows-a-sign-in-with-its-email). The other features get a phase when the project owner decides to build them.
- Phase 6 follows phase 4 directly, with the dummy accounts, because time is short. Phase 5 comes after it, and is needed before real students use the app.

## Phase 1: Foundation and sign-in

**Goal:** someone can open the app, sign in with a dummy account or sign up, see their profile, and sign out. All the tools for building and testing are in place.

**Depends on:** nothing for TASK-1 to TASK-7. TASK-8 needs accounts with GitHub for the code, Neon for the database, and Vercel for the website. The project owner created them on 26 December 2026.

| ID | Task | Requirements | Status |
|---|---|---|---|
| TASK-1 | Project skeleton: Next.js with TypeScript in the project root, organised as described in DEC-15, with linting and type checking. One command runs every check. Styled with Tailwind CSS | | Done |
| TASK-2 | Local database: PostgreSQL 18 in Docker, the same version as the live one on Neon, on port 54329, so that it does not clash with other software on PostgreSQL's usual port, 5432. The Docker image for version 18 keeps its data in `/var/lib/postgresql`, not in `/var/lib/postgresql/data` like the one for version 17. A separate database for tests. Drizzle with migrations | | Done |
| TASK-3 | Settings: one file for the limits, and a checked list of environment variables with an example file. Real values go in `.env.local`. Git ignores that file, build output, and dependencies | | Done |
| TASK-4 | Sign-in with Better Auth: email and password, sessions and attempt counts kept in the database. Landing page, sign-in page, sign-out, and protection for every other page and the API. Refusing suspended students comes with TASK-27 | REQ-1 | Done |
| TASK-5 | Demo data script: resets a database to a few made-up students and one administrator. Passwords come from environment variables. A safety check makes sure that the script only runs on demo databases, so real data cannot be deleted by accident. It looks for a mark that is stored in the database itself. A separate command sets this mark once, and the reset keeps it | REQ-1, REQ-2 | Done |
| TASK-6 | Read-only profile page, and page layout: navigation, loading, empty, error, and not-found states, on a computer and on a phone-sized screen | REQ-2, REQ-21 | Done |
| TASK-7 | Test set-up: Vitest with a real PostgreSQL, and Playwright signed in with dummy accounts. Steps such as signing in are written once, so that the recording of the demo video can reuse them | | Done |
| TASK-8 | First deployment: code on GitHub (`Ragini-Metlapalli/campusride`), database on Neon in Singapore (project `floral-firefly-18019804`), app on Vercel in Singapore, migrations, demo data, and instructions in the README | | Done |
| TASK-34 | Sign-up on the demo site ([DEC-21](DECISIONS.md#dec-21-users-can-sign-up-on-the-demo-site)), and the 11 dummy students of the demo | REQ-1, REQ-2 | Done |

**Tests:** TEST-1 to TEST-7, TEST-96; its part of TEST-83

**Rule for the live database:** its password goes only into Vercel's settings, never into the project's local settings (`.env.local`), where the tests and the reset command could use it by mistake. That rules out `neon init`, and pulling Neon's variables into the project, because both write the live password into a local file. `vercel link` and `vercel env pull` write such a file as well, so they are only run outside the project folder. `npm run demo:live` asks Neon for the password each time it runs, and does not save it. Its reset deletes every account and every ride on the live site, so Claude Code has to ask before it runs this command (`.claude/settings.json`).

**Main risk:** getting the first deployment to work with the database. By default, the sign-in library Better Auth counts sign-in attempts in memory. That does not work on Vercel, where the site can run on several servers that do not share their memory, so the counts have to be kept in the database. Better Auth's own way of counting there blocks people who are below the limit, so `src/server/attempts.ts` does the counting instead.

## Phase 2: The core journey, with open groups

**Goal:** two students can find each other, share a cab, and see how to reach each other.

**Depends on:** phase 1, and a free key for Geoapify, the place search service. TASK-12 to TASK-17 need TASK-11.

| ID | Task | Requirements | Status |
|---|---|---|---|
| TASK-9 | Place search behind one interface (`src/server/place-search.ts`), with a limit per student and per network address ([ISSUE-19](KNOWN_ISSUES.md#issue-19-anyone-can-create-accounts-on-the-demo-site)). Common places from a list in the app ([DEC-22](DECISIONS.md#dec-22-a-built-in-list-of-common-places)). Map, pin, and placing the pin by hand | REQ-3 | Done |
| TASK-10 | Rules as plain functions in `src/rules/`: distance, same journey, ordering of results, and whether a group has closed or finished at a given time | REQ-4, REQ-8, REQ-12 | Done |
| TASK-11 | Tables for groups and memberships, locked transactions (DEC-18), and the database rules (DEC-19), which were proven on Neon first | REQ-8 | Done |
| TASK-12 | Trip form and search results | REQ-3, REQ-4 | Done |
| TASK-13 | Create and join open groups, with one group per journey. The form asks for the joining type only from phase 3 on, which brings approval-based groups. Until phase 4 brought swapping, someone who was already in a group for the journey was refused, with a link to it | REQ-5, REQ-6, REQ-8 | Done |
| TASK-14 | Group page: seats, members, fare, phone numbers, and WhatsApp chat. Closing and finishing by the clock | REQ-12, REQ-14, REQ-16, REQ-20 | Done |
| TASK-15 | The My trips page | REQ-18 | Done |
| TASK-16 | Button for sharing a group on WhatsApp | REQ-15 | Done |
| TASK-17 | Demo start state: groups that dummy students have already created and joined (`scripts/demo-groups.ts`). Later phases add their own part, such as waiting requests in phase 3 | REQ-23 | Done |

**Tests:** TEST-13 to TEST-21, TEST-23 to TEST-27, TEST-37 to TEST-40, TEST-48, TEST-67, TEST-71 to TEST-74, TEST-82, TEST-89, TEST-90, TEST-98; its part of TEST-12, TEST-22, TEST-66, TEST-77, TEST-83, TEST-87, TEST-88, TEST-95, TEST-97

**Main risks:** place search quality around the campus, which led to the list of common places, and the database rule for one group per journey, which works on Neon.

## Phase 3: Approval-based groups

**Goal:** an organiser can choose who joins, and a student can wait for several groups without ending up in two.

**Depends on:** phase 2. It reuses the function that confirms a student.

| ID | Task | Requirements | Status |
|---|---|---|---|
| TASK-18 | Ask to join, withdraw, approve, and reject, with the deadline for a request | REQ-7 | Done |
| TASK-19 | Automatic withdrawal of other requests | REQ-8 | Done |
| TASK-20 | Notifications with the bell, also for the events of phase 2. Waiting requests on the My trips page | REQ-17, REQ-18 | Done |

**Tests:** TEST-29 to TEST-36, TEST-41 to TEST-46, TEST-76, TEST-99 to TEST-101; its part of TEST-11, TEST-22, TEST-47, TEST-66, TEST-75, TEST-77, TEST-83, TEST-87, TEST-88, TEST-97

**Main risk:** two organisers approving the same student at the same moment.

## Phase 4: Changing plans

**Goal:** plans can change without leaving anyone stranded or any seat count wrong.

**Depends on:** phase 3. It reuses the notifications.

| ID | Task | Requirements | Status |
|---|---|---|---|
| TASK-21 | Leave, with handover. From then on, whoever is refused a second ride for a journey is also told to leave the first one (REQ-8) | REQ-10, REQ-8 | Done |
| TASK-22 | Change, remove, and cancel | REQ-11 | Done |
| TASK-23 | Booking status | REQ-13 | Done |
| TASK-24 | Swap groups | REQ-9 | Done |
| TASK-25 | Show the new details when they change while someone is joining or asking | REQ-6, REQ-7 | Done |

**Tests:** TEST-28, TEST-49 to TEST-65, TEST-68 to TEST-70, TEST-91, TEST-102, TEST-103; its part of TEST-11, TEST-12, TEST-22, TEST-47, TEST-75, TEST-83, TEST-87, TEST-88, TEST-95, TEST-97

**Main risk:** several of these happening at the same moment.

## Phase 5: Ready for real students

**Goal:** misuse can be reported and stopped, and real students can use their own copy of the site.

**Depends on:** phase 4. It reuses the functions that end a membership and close a group. TASK-28 needs a Google sign-in setup that only the project owner can create.

| ID | Task | Requirements | Status |
|---|---|---|---|
| TASK-26 | Reports | REQ-19 | Not started |
| TASK-27 | Administrator pages: review reports, disable a group, suspend a student, lift a suspension | REQ-19 | Not started |
| TASK-28 | The copy of the site for real students, with Google sign-in, the access code, and phone numbers, and without the sign-up form of the demo site | REQ-1, REQ-2 | Not started. The college email could replace Google and the access code ([ISSUE-35](KNOWN_ISSUES.md#issue-35-whether-the-college-allows-a-sign-in-with-its-email)) |

**Tests:** TEST-8 to TEST-10, TEST-78 to TEST-81, TEST-92, TEST-93; its part of TEST-11, TEST-22, TEST-75, TEST-83, TEST-97

**Main risk:** a missed permission check.

## Phase 6: Launch check

**Goal:** the app is ready to hand in and to show.

**Depends on:** phase 4. When phase 5 is built, everything is checked again.

| ID | Task | Requirements | Status |
|---|---|---|---|
| TASK-29 | Run every test of the finished phases again, and try the whole journey in a phone's browser | All | In progress: every test has run again, also in Firefox and in WebKit, the engine of Safari, and the whole journey works on the live site. The journey on real phones (TEST-84) remains |
| TASK-30 | Go through every page for wording, empty states, and errors | REQ-21 | Done |
| TASK-31 | README for people who are new to the project: what it is, how to try it, how to run it | | Done |
| TASK-32 | Record the final demo video | | Not started |

**Tests:** TEST-84, TEST-104 to TEST-111, and every test of the finished phases again

**Main risk:** problems that only appear on phones.

## Phase 7: Travel periods

**Goal:** before a vacation or the exam weeks, students see the groups for this time first.

**Depends on:** phase 6.

| ID | Task | Requirements | Status |
|---|---|---|---|
| TASK-33 | Administrator form and the table for periods, assigning the groups to their period, and showing them first before the period starts | REQ-22 | Blocked: waits for [ISSUE-36](KNOWN_ISSUES.md#issue-36-where-students-see-the-groups-of-a-travel-period) |

**Tests:** TEST-85, TEST-86, TEST-94, TEST-114; its part of TEST-11
