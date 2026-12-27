# CampusRide

Every vacation, students of IIIT Bangalore look for others to share a cab or an auto with. They ask in WhatsApp groups, where messages get buried and nobody can see whether a seat is still free. On CampusRide, a student enters where and when they are going, sees the rides that fit, and joins one or creates their own.

It is a web application, and was built for an assignment about making college life better.

![The page of a ride: the time, the seats, and the fare on the left, and who is in it and the pickup point on the right](docs/images/ride.png)

## Try it online

<https://campusride-smoky.vercel.app>

1. Press "Sign up". The name and the email address can be made up, because nothing is ever sent to them. Please do not use a password that you use elsewhere.
2. Search for a ride from campus to "airport", tomorrow at 11:45 pm. Made-up students have already created rides, so there is something to join.
3. To see both sides, sign up a second time in a private window. Create a ride with one account, choose "People I accept", and ask to join it with the other. Open pages update themselves.

The site is a demo. Its data is deleted from time to time, and all phone numbers are made up, so a WhatsApp chat reaches nobody. After a quiet time, the first page takes a few seconds longer, because the free database has gone to sleep.

## What it can do

- **Find a ride** by place and time. Each result says why it fits, for example "Leaves 45 minutes after your time".
- **Join at once, or ask first.** Whoever creates a ride chooses between the two, and accepts or declines each request.
- **Change plans.** Everyone can leave a ride, or switch in a single step to another one that is open to anyone. Whoever manages a ride can also edit it, remove someone, cancel it, or hand it over by leaving.
- **Get in touch.** A button shares a ride on WhatsApp. Once a ride is full, is being booked, or leaves within an hour, the people in it see each other's phone numbers.
- **Stay up to date.** A bell shows what has changed, and open pages update themselves.

Not built yet: sign-in with the college email, travel periods (before a vacation, the rides for it are shown first), reports about misuse, the pages where an administrator handles them, and a separate copy of the site for real students. The [future scope](docs/PRODUCT_REQUIREMENTS.md#future-scope) describes what else could come later, and the [implementation plan](docs/IMPLEMENTATION_PLAN.md) shows what is finished.

The code and the documents say "group" for what the site calls a ride, and "organiser" for the person who manages it. [DEC-26](docs/DECISIONS.md#dec-26-the-words-on-the-site) explains why.

## Worth a look

- **Two people, one seat.** When several students press "Join" for the last seat at the same moment, exactly one gets it. The app locks the student and the ride before it checks whether a seat is free ([DEC-18](docs/DECISIONS.md#dec-18-every-membership-change-is-one-locked-transaction)), and the database itself refuses more people than seats ([DEC-19](docs/DECISIONS.md#dec-19-the-database-itself-refuses-a-second-seat)). In [a test](tests/rules/groups.test.ts), ten students try it at once.
- **Midnight does not matter.** Someone who wants to leave at 11:45 pm also finds the ride at 12:30 am, and sees that it leaves on the next day. Nobody has to search both dates ([DEC-4](docs/DECISIONS.md#dec-4-compare-distance-and-hours-not-dates)).
- **Nobody agrees to something they have not read.** If a ride changes while someone is about to join, or if switching, leaving, or cancelling means more by now than the page has said, the site says what is new and asks again ([DEC-17](docs/DECISIONS.md#dec-17-details-that-change-while-someone-is-joining), [DEC-25](docs/DECISIONS.md#dec-25-every-step-that-others-notice-has-a-page-of-its-own)). One known gap is left: who takes over a ride ([ISSUE-25](docs/KNOWN_ISSUES.md#issue-25-who-takes-over-can-change-while-an-organiser-reads-the-question)).
- **Phone numbers stay private** until the people in a ride need them, and while they are visible, nobody new can join ([DEC-1](docs/DECISIONS.md#dec-1-phone-numbers-appear-only-when-a-group-is-settled)).
- **Left out of this version:** booking a cab, payments, and chat, because cab apps and WhatsApp already do that well. All three could be added later ([future scope](docs/PRODUCT_REQUIREMENTS.md#future-scope)).

## Built with

- **Next.js 16** with React and TypeScript, as one application for the pages and the API
- **PostgreSQL 18**, with Drizzle for the tables and the queries
- **Better Auth** for signing in, **Zod** for checking what users enter, and **Tailwind CSS** for the design
- **MapLibre** with OpenFreeMap for the map, and **Geoapify** for the place search
- **Vitest** and **Playwright** for the tests

[DEC-15](docs/DECISIONS.md#dec-15-technology) explains the important choices, and what else was considered.

## Run it on your computer

To try the site, use the live one above. You only need this if you want to run or change the code.

You need [Node.js 22](https://nodejs.org/en/download), and [Docker](https://docs.docker.com/get-started/get-docker/) with Docker Compose 2.23.1 or newer, which Docker Desktop includes. `node --version` and `docker compose version` show what you have. Docker has to be running.

1. Get the code with `git clone https://github.com/Ragini-Metlapalli/campusride.git`, and go to the new folder with `cd campusride`. All commands below run there.
2. Install the packages with `npm install`. It reports four moderate findings, which concern a development tool and not the site ([ISSUE-18](docs/KNOWN_ISSUES.md#issue-18-a-development-tool-has-a-known-weakness)).
3. Copy `.env.example` to `.env.local`, and fill in every empty value. The file explains each one. The place search uses a free key from [Geoapify](https://www.geoapify.com/). To run the site without a key, enter any word instead. The airport, the stations, and the other common places are then still suggested, and every other place can be set on the map.
4. Start the database with `npm run db:start`, and create its tables with `npm run db:migrate`. At the end, it says "The tables are up to date."
5. Run `npm run demo:mark` once, before anyone signs up. It marks the database as one that only holds made-up data. The command in the next step empties the database, and refuses to run without this mark, so that it cannot delete real data by accident.
6. Fill the database with `npm run demo:reset`. It creates 12 dummy accounts, which are ready-made accounts with made-up data, together with their rides, and lists the email addresses.
7. Start the site with `npm run dev`, and open <http://localhost:3000>. Sign in as `priya@campusride.example` with the password that you entered as `DEMO_STUDENT_PASSWORD`, or sign up.

To check that everything works, search for a ride from campus to "airport", tomorrow at 11:45 pm. You should see three rides.

If something does not work:

- **"Some environment variables are missing or wrong"**: a value in `.env.local` is empty or too short. The message names it.
- **Signing in says "Something went wrong on our side"**: the address in the browser is not the one in `BETTER_AUTH_URL`. If another program uses port 3000, `npm run dev` takes the next free port and says so. Enter that address in `BETTER_AUTH_URL`, and start the site again.
- **"password authentication failed"**: the database keeps the password from its first start. If you have changed `POSTGRES_PASSWORD` since then, delete the database with `docker compose --env-file .env.local down --volumes`, and go on from step 4.

## Tests

`npm run check` runs every check: linting, type checking, more than 430 rule tests, the build, and more than 250 browser tests. It takes about ten minutes.

- **Rule tests** call the code directly and use a real PostgreSQL database, also with many students at the same moment.
- **Browser tests** use the finished site as a student would, in Chromium, on a computer and at the size of a phone.

The [test plan](docs/TEST_PLAN.md) lists the scenarios behind them, with the results, and says what has not been tested yet.

The tests need the database, so start it first. They use a separate test database, so the data of your site stays as it is. Before the first time, download the browser with `npx playwright install chromium`. On Linux, `npx playwright install --with-deps chromium` also installs the system libraries that it needs. Error lines that start with `[WebServer]` are normal, because some tests take the database away on purpose. What counts is the summary at the end.

The browser tests also run in Firefox and in WebKit, the engine of Safari. Download them with `npx playwright install firefox webkit`, or on Linux with `npx playwright install --with-deps firefox webkit`, because WebKit needs more system libraries. Then run `npm run build`, and for example `npx playwright test --project=firefox`. The other two are called `safari` and `iphone`.

## Commands

| Command | What it does |
|---|---|
| `npm run check` | Runs every check |
| `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:browser` | Each of these runs one check: linting, type checking, the rule tests, or the browser tests. The browser tests use the built site, so run `npm run build` first |
| `npm run demo:reset` | Puts the demo data back to its start state. Everything else in the database is deleted, including accounts that users created by signing up |
| `npm run db:generate` | Writes a migration after a change in `src/server/db/schema.ts`. A migration is a file with the commands that change the database tables |
| `npm run db:stop` | Stops the database and keeps its data. To delete the data as well, run `docker compose --env-file .env.local down --volumes` |

## How the code is organised

| Folder | What belongs there |
|---|---|
| `src/app/` | Pages and API routes. `(public)` holds the pages for signed-out users, `(signed-in)` the pages for signed-in users |
| `src/components/` | What the pages are made of, such as forms, buttons, and maps. Nearly all code that runs in the browser is here |
| `src/rules/` | The rules of the app, as functions that do not use the database or the network, and the checks of what users enter |
| `src/server/` | Everything that uses the database or another service. The tables are defined in `db/schema.ts` |
| `src/settings.ts`, `src/env.ts`, `src/messages.ts` | Every limit from the requirements, the environment variables, and the messages that several parts of the app use |
| `src/proxy.ts` | Runs before every page and API route, and lets signed-out users see only what is public |
| `drizzle/` | The migrations, which create and change the database tables |
| `scripts/` | The scripts that apply migrations and reset the demo data |
| `tests/` | `rules/` holds the rule tests (with Vitest), `browser/` the browser tests (with Playwright), and `steps/` the actions that several tests share, such as signing in |

The [development guide](docs/DEVELOPMENT.md) describes how to add a page, an API route, a form, or a table, and how to work on two tasks at the same time.

## Deployment

The live site is hosted on Vercel, and its database on Neon, a hosting service for PostgreSQL. As set in `vercel.json`, Vercel builds the site only from the `main` branch, and runs the pages and API routes in Singapore, close to the database. After a successful build, Vercel updates the tables of the live database, and then puts the new version online. If a build fails, nothing changes.

The values of `DATABASE_URL`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL` for the live site are stored only in Vercel's settings. They do not belong in this repository or in a local file such as `.env.local`. The live site also needs `GEOAPIFY_API_KEY` in Vercel's settings, which can be the same key as the local one. If one of these values is missing, a deployment stops before it changes anything, and the site stays as it was.

`npm run demo:live reset` puts the live site back to the start state of the demo, with the passwords from `.env.local` for the dummy accounts. **It deletes every account that someone has created there, and every ride.** It has to run at least every three weeks, because by then, all rides of the start state have left ([ISSUE-23](docs/KNOWN_ISSUES.md#issue-23-the-demo-runs-out-of-upcoming-groups)). The command works on Linux and macOS. It needs [Neon's command-line tool](https://neon.com/docs/reference/neon-cli), signed in with an account that has access to the live database. A new live database first has to be marked as a demo database with `npm run demo:live mark`.

## Documentation

- [Product requirements](docs/PRODUCT_REQUIREMENTS.md): the problem, who has it, what the site does, and what could come next
- [Decisions](docs/DECISIONS.md): what was decided about the product and the technology, what else was considered, and why
- [Implementation plan](docs/IMPLEMENTATION_PLAN.md): the phases, and what is finished
- [Test plan](docs/TEST_PLAN.md): the test scenarios with their results
- [Known issues](docs/KNOWN_ISSUES.md): the risks, and what the site cannot do
- [Learnings](docs/LEARNINGS.md): what went wrong on the way, and what to do differently
- [Development guide](docs/DEVELOPMENT.md): how to add something to the code

The entries in these documents have short IDs, which other documents and comments in the code refer to: `REQ` for a requirement, `DEC` for a decision, `TASK` for a task, `TEST` for a test scenario, and `ISSUE` for a known issue.

Some files mention a `reference/` folder. It holds the assignment and planning material, and is not part of this repository.

## Working with Claude Code

The project is built with Claude Code, an AI coding assistant. The requirements, the first 20 decisions, and 95 test scenarios were written before the first line of code. The site was then built in phases, and at the end of each one, everything built so far was tested together.

The instructions for Claude Code are in [CLAUDE.md](CLAUDE.md), and its skills, which are instructions for recurring tasks, are in [.claude/skills/](.claude/skills/). Before every commit, a [reviewer](.claude/agents/change-reviewer.md), a separate Claude that has not seen the work, checks the whole change. [.mcp.json](.mcp.json) lets Claude Code open the site in a real browser and try it out, and [.claude/settings.json](.claude/settings.json) makes it ask before it commits, pushes, or resets the live site. Open this folder itself in Claude Code, not a parent folder, so that it finds all of this.
