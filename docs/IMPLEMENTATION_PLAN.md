# Implementation Plan

This document sets out the agreed implementation phases, with their dependencies, tasks, and completion criteria, and tracks progress against them. It does not contain time estimates or a schedule.

## How the plan works

- Each phase ends with a working product and builds on the one before. The behaviour is described in [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md), so the tasks here only point to it.
- A phase is done when all its tasks are done, its tests in [TEST_PLAN.md](TEST_PLAN.md) pass, and the change has been through the commit rule in [CLAUDE.md](../CLAUDE.md). Once TASK-8 is done, the main journey is also tried on the deployed site.
- A task is **Not started**, **In progress**, **Implemented, not verified**, **Done**, or **Blocked**. A blocked task waits for a decision that is not approved yet, and so do the tasks that need it. A phase can finish without a blocked task and its tests if nothing else needs them.
- From phase 2 on, each phase also records its scenes for the demo video, as described in the demo plan that is kept locally in `reference/`.
- If time runs short, phase 6 can follow phase 4 directly, with the dummy accounts. Phase 5 is needed before real students use the app.

## Phase 1: Foundation and sign-in

**Goal:** someone can open the app, sign in with a dummy account, see their profile, and sign out. All the tools for building and testing are in place.

**Depends on:** nothing for TASK-1 to TASK-7. TASK-8 needs the owner's accounts with GitHub, Neon, and Vercel. The owner created them on 26 December 2026. This computer is connected to all three.

| ID | Task | Requirements | Status |
|---|---|---|---|
| TASK-1 | Project skeleton: Next.js with TypeScript in the project root, organised as described in DEC-15, with linting and type checking. One command runs every check. The styling approach is proposed to the owner first | | Not started |
| TASK-2 | Local database: PostgreSQL 18 in Docker, the same version as the live one on Neon, on port 54329, because 5432 is already in use on the owner's computer. The image keeps its data in `/var/lib/postgresql`, not in `/var/lib/postgresql/data` as version 17 did. A separate database for tests. Drizzle with migrations | | Not started |
| TASK-3 | Settings: one file for the limits, and a checked list of environment variables with an example file. Real values go in `.env.local`. Git ignores that file, build output, and dependencies | | Not started |
| TASK-4 | Sign-in with Better Auth: email and password, registration switched off, sessions and attempt counts kept in the database. Landing page, sign-in page, sign-out, and protection for every other page and the API. Refusing suspended students comes with TASK-27 | REQ-1 | Not started |
| TASK-5 | Demo data script: resets a database to a few made-up students and one administrator. Passwords come from environment variables. It refuses to run unless the database carries a demo mark. The mark is a value stored in the database itself. A separate command sets it once, and the reset keeps it | REQ-1, REQ-2 | Not started |
| TASK-6 | Read-only profile page, and page layout: navigation, loading, empty, error, and not-found states, on a computer and on a phone-sized screen | REQ-2, REQ-21 | Not started |
| TASK-7 | Test set-up: Vitest with a real PostgreSQL, and Playwright signed in with dummy accounts. Steps such as signing in are written once, so that the demo recording can reuse them | | Not started |
| TASK-8 | First deployment: code on GitHub (`Ragini-Metlapalli/campusride`), database on Neon in Singapore (project `floral-firefly-18019804`), app on Vercel in Singapore, migrations, demo data, and instructions in the README | | Not started |

**Tests:** TEST-1 to TEST-7; its part of TEST-83

**Rule for the live database:** its password goes only into Vercel's settings, never into the local ones, where the tests and the reset command could reach it. That rules out `neon init`, and pulling Neon's variables into the project, because both write the live password into a local file.

**Main risk:** getting the first deployment to work with the database. Better Auth keeps attempt counts in memory by default, which does not work on Vercel, so they have to be kept in the database.

## Phase 2: The core journey, with open groups

**Goal:** two students can find each other, share a cab, and see how to reach each other.

**Depends on:** phase 1, and the owner's free Geoapify key. TASK-12 to TASK-17 need TASK-11.

| ID | Task | Requirements | Status |
|---|---|---|---|
| TASK-9 | Place search behind one interface, with a limit per student. Map, pin, and placing the pin by hand | REQ-3 | Not started |
| TASK-10 | Rules as plain functions: distance, same journey, ordering of results, and what the clock says about a group | REQ-4, REQ-8, REQ-12 | Not started |
| TASK-11 | Tables for groups and memberships, locked transactions (DEC-18), and the database rules (DEC-19). Prove the rules on Neon before building on them | REQ-8 | Not started |
| TASK-12 | Trip form and search results | REQ-3, REQ-4 | Not started |
| TASK-13 | Create and join open groups, with one group per journey | REQ-5, REQ-6, REQ-8 | Not started |
| TASK-14 | Group page: seats, members, fare, phone numbers, and WhatsApp chat. Closing and finishing by the clock | REQ-12, REQ-14, REQ-16, REQ-20 | Not started |
| TASK-15 | My trips | REQ-18 | Not started |
| TASK-16 | Share button | REQ-15 | Not started |
| TASK-17 | Demo start state: groups that dummy students have already created and joined. Later phases add their own part, such as waiting requests in phase 3 | REQ-23 | Not started |

**Tests:** TEST-13 to TEST-21, TEST-23 to TEST-27, TEST-37 to TEST-40, TEST-48, TEST-67, TEST-71 to TEST-74, TEST-82, TEST-89, TEST-90; its part of TEST-12, TEST-22, TEST-66, TEST-77, TEST-83, TEST-87, TEST-88, TEST-95

**Main risks:** place search quality around the campus, and the database rule for one group per journey.

## Phase 3: Approval-based groups

**Goal:** an organiser can choose who joins, and a student can wait for several groups without ending up in two.

**Depends on:** phase 2. It reuses the function that confirms a student.

| ID | Task | Requirements | Status |
|---|---|---|---|
| TASK-18 | Ask, withdraw, approve, and reject, with the deadline | REQ-7 | Not started |
| TASK-19 | Automatic withdrawal of other requests | REQ-8 | Not started |
| TASK-20 | Notifications with the bell, also for the events of phase 2. Waiting requests in My trips | REQ-17, REQ-18 | Not started |

**Tests:** TEST-29 to TEST-36, TEST-41 to TEST-47, TEST-76; its part of TEST-11, TEST-22, TEST-66, TEST-75, TEST-77, TEST-83, TEST-87, TEST-88

**Main risk:** two organisers approving the same student at the same moment.

## Phase 4: Changing plans

**Goal:** plans can change without leaving anyone stranded or any seat count wrong.

**Depends on:** phase 3. It reuses the notifications.

| ID | Task | Requirements | Status |
|---|---|---|---|
| TASK-21 | Leave, with handover | REQ-10 | Not started |
| TASK-22 | Change, remove, and cancel | REQ-11 | Not started |
| TASK-23 | Booking status | REQ-13 | Not started |
| TASK-24 | Swap groups | REQ-9 | Not started |
| TASK-25 | Show the new details when they change while someone is joining or asking | REQ-6, REQ-7 | Not started |

**Tests:** TEST-28, TEST-49 to TEST-65, TEST-68 to TEST-70, TEST-91; its part of TEST-11, TEST-12, TEST-22, TEST-75, TEST-83, TEST-87, TEST-88, TEST-95

**Main risk:** several of these happening at the same moment.

## Phase 5: Ready for real students

**Goal:** misuse can be reported and stopped, and real students can use their own copy.

**Depends on:** phase 4. It reuses the functions that end a membership and close a group. TASK-28 needs a Google sign-in setup that only the owner can create.

| ID | Task | Requirements | Status |
|---|---|---|---|
| TASK-26 | Reports | REQ-19 | Not started |
| TASK-27 | Administrator pages: review reports, disable a group, suspend a student, lift a suspension | REQ-19 | Not started |
| TASK-28 | The copy for real students, with Google sign-in, the access code, and phone numbers | REQ-1, REQ-2 | Not started |

**Tests:** TEST-8 to TEST-10, TEST-78 to TEST-81, TEST-92, TEST-93; its part of TEST-11, TEST-22, TEST-75, TEST-83

**Main risk:** a missed permission check.

## Phase 6: Launch check

**Goal:** the app is ready to hand in and to show.

**Depends on:** phase 5, or phase 4 if time runs short.

| ID | Task | Requirements | Status |
|---|---|---|---|
| TASK-29 | Run every test of the finished phases again, and try the whole journey in a phone's browser | All | Not started |
| TASK-30 | Go through every page for wording, empty states, and errors | REQ-21 | Not started |
| TASK-31 | README for visitors: what it is, how to try it, how to run it | | Not started |
| TASK-32 | Record the final demo video | | Not started |

**Tests:** TEST-84, and every test of the finished phases again

**Main risk:** problems that only appear on phones.

## Phase 7: Travel periods

**Goal:** students can filter by periods such as a vacation.

**Depends on:** phase 6. It is only built if it is still wanted.

| ID | Task | Requirements | Status |
|---|---|---|---|
| TASK-33 | Administrator form, search filter, and the table for periods | REQ-22 | Not started |

**Tests:** TEST-85, TEST-86, TEST-94; its part of TEST-11
