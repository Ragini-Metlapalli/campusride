# Decisions

This document records important product and technical decisions: the alternatives considered, the rationale, the trade-offs, and the status of each decision. The product behaviour that results from a decision is specified in [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md).

The numbers of DEC-1 to DEC-16 match D1 to D16 in the Stage 2 review. "The owner" is the project owner.

## Product decisions

### DEC-1: Phone numbers appear only when a group is settled

- **Status:** Approved on 25 December 2026 by the owner, who asked for numbers to be protected once a match is done.
- **Problem:** members have to be able to talk, and chat is left out. But if every member sees every number at once, anyone could join an open group just to read them.
- **Options:**
  - Show numbers only once the group is settled (chosen).
  - Show numbers to every member at once: simpler, but open to misuse.
  - Let the organiser paste a WhatsApp group link: an extra step, and it exposes the same numbers.
- **Why:** nobody can join a group while its numbers are visible. WhatsApp groups show every number to everyone, so this is already better than today. It is not airtight, see [ISSUE-9](KNOWN_ISSUES.md#issue-9-phone-numbers-can-still-be-collected).
- **Affects:** REQ-12, REQ-13, REQ-14

### DEC-2: One seat per student

- **Status:** Approved on 25 December 2026 by the owner.
- **Problem:** the draft let a student ask for several seats. Then it is unclear who the second person is, and whether the fare is split by person or by seat.
- **Options:** one seat each (chosen), or up to two seats with extra rules for fares and unknown passengers.
- **Why:** seats, fare, and "who is in the cab" stay clear. The cost is that two friends each need an account, and could be separated if only one seat is left.
- **Affects:** REQ-5, REQ-6, REQ-16

### DEC-3: One end of every trip is the campus

- **Status:** Approved on 25 December 2026 by the owner.
- **Problem:** with two free places, direction and "same journey" are hard to define exactly.
- **Options:** the campus area at one end (chosen), or two free places.
- **Why:** direction becomes a clear choice, and there is only one place to type. The cost is that trips between two places away from campus are not supported.
- **Affects:** REQ-3, REQ-4, REQ-8

### DEC-4: Compare distance and hours, not dates

- **Status:** Approved on 25 December 2026 by the owner, who asked for hours instead of dates so that nobody has to search twice around midnight.
- **Problem:** "one group per journey" needs an exact test. Distance is tricky: group A can be near B, and B near C, while A is not near C. Dates fail around midnight.
- **Options:**
  - The same-journey limits are twice the search limits (chosen).
  - Smaller same-journey limits: two groups from one search could then both be joined.
  - Compare dates: a student would have to search two dates, and could hold seats on both sides of midnight.
- **Why:** two groups that fit one search can lie on opposite sides of it, so they can be twice the search distance and twice the search time apart, but never more. Doubling both closes every gap with one simple rule. A check of 400,000 random pairs on 25 December 2026 found none that slipped through.
- **Cost:** two different places close to each other, in the same direction and within the time limit, count as one journey. An exam centre in the morning and a station 3 km from it that evening would clash. The same exam centre on two mornings in a row does not.
- **Affects:** REQ-4, REQ-8

### DEC-5: Swap groups in one step

- **Status:** Approved on 26 December 2026 by the owner.
- **Problem:** a student who is in a group may find a better one, or want to start their own.
- **Options:**
  - Ask once, then leave and join together (chosen).
  - Refuse until they leave the first group: simpler, but if the new group fills up in between, they lose both.
  - Let them hold both until the new group has members: they would be promised to two groups at once.
- **Why:** the student can never end up with nothing, and never in two groups.
- **Affects:** REQ-9

### DEC-6: The earliest member takes over from the organiser

- **Status:** Approved on 25 December 2026 by the owner.
- **Problem:** the draft did not say what happens when the organiser leaves. One person's change of plan could strand everyone.
- **Options:** the member who joined first takes over (chosen), or the organiser has to pick a successor or cancel.
- **Why:** nobody is stranded, and no extra screen is needed.
- **Affects:** REQ-10

### DEC-7: Two labels on a group

- **Status:** Approved on 26 December 2026 by the owner.
- **Problem:** the draft had one list of statuses. But a group can be full while no cab is booked, so one label cannot say both. That the two are separate is already agreed, and so are the three booking statuses (DEC-8). This decision is only about how they are shown.
- **Options:** two labels (chosen), or one list that the organiser updates by hand.
- **Why:** "Seats: 3 of 4 taken" is counted by the app, so it is never out of date. "Cab: Not booked, Booking, or Booked" is set by the organiser with a button.
- **Affects:** REQ-13

### DEC-8: The organiser runs the booking

- **Status:** Approved on 25 December 2026 by the owner.
- **Problem:** a group's booking is "Not booked", "Booking", or "Booked". The draft let "an authorised group member" change it, without saying who authorises them.
- **Options:** only the organiser (chosen), or any member.
- **Why:** one person is in charge. Starting the booking also closes the group, so students who are waiting get an answer, and no separate "close" step is needed.
- **Affects:** REQ-13

### DEC-9: Date, time, and places lock when someone joins or asks

- **Status:** Approved on 25 December 2026. The owner asked for this rule.
- **Problem:** people choose a group for its time and place. A later change could make them miss a flight or a train.
- **Options:** lock them as soon as someone else is involved (chosen), allow changes to the time and tell everyone, or never allow changes.
- **Why:** nobody's plan changes without their agreement, and an organiser who is still alone can fix a mistake. An organiser who needs another time later cancels the group or leaves it.
- **Affects:** REQ-11

### DEC-10: The organiser can remove a member

- **Status:** Approved on 25 December 2026 by the owner.
- **Problem:** anyone can join an open group, and the only remedy was to cancel it.
- **Options:** the organiser can remove members until departure (chosen), only before booking, or only an administrator can.
- **Why:** a limit at booking would protect nobody, because the booking can be switched back.
- **Affects:** REQ-11

### DEC-11: Travel periods come last

- **Status:** Approved on 25 December 2026 by the owner.
- **Problem:** the draft had travel periods managed by administrators in the MVP. They need their own screens and rules, but do not help a student find or join a group. The assignment asks for minimum features.
- **Options:** build them last, as a search filter (chosen), or keep them in the MVP.
- **Why:** students can already search by date and time. Everything else works without them.
- **Affects:** REQ-22

### DEC-12: Dummy accounts for now

- **Status:** Approved on 25 December 2026. The owner asked for dummy student and administrator accounts instead of college sign-in.
- **Problem:** building, testing, and showing the app must not depend on college accounts. The college's mail records point to Microsoft, so Google sign-in could not check them anyway.
- **Options:** ready-made accounts with a password (chosen), Google sign-in from the start, which automated tests cannot use, or Microsoft sign-in, which may need the college's permission.
- **Why:** tests, the demo video, and visitors all use the same normal sign-in page.
- **Affects:** REQ-1, REQ-2

### DEC-13: Share a group on WhatsApp

- **Status:** Approved on 26 December 2026 by the owner.
- **Problem:** with few groups, most searches find nothing. This is the biggest risk for the product, see [ISSUE-6](KNOWN_ISSUES.md#issue-6-too-few-groups-at-the-start).
- **Options:** a share button that opens WhatsApp with the trip and its link typed in (chosen), or rely on search alone.
- **Why:** it reaches students where they already are, for very little work. It is an ordinary web link, with no account or cost, and worked in a browser on 25 December 2026.
- **Affects:** REQ-15

### DEC-14: What an administrator can do

- **Status:** Approved on 25 December 2026 by the owner.
- **Problem:** real students can misuse the app, and someone has to be able to act.
- **Options:** dismiss a report, disable a group, suspend a student, and lift a suspension (chosen), or disable groups only.
- **Why:** this is the minimum that stops a repeat offender and can undo a mistake.
- **Affects:** REQ-19

### DEC-16: A separate copy for real students

- **Status:** Approved on 26 December 2026 by the owner. It is built in phase 5.
- **Problem:** the site we build and submit has shared dummy accounts, including an administrator. Real students must never be exposed to those.
- **Options:**
  - A second copy of the site with an empty database and no dummy accounts. Students sign in with Google, and enter an access code once, shared in the college's WhatsApp groups (chosen).
  - One site for both, after deleting the dummy accounts and data.
- **Why:** the two can never mix. The access code does not prove that someone is a student, because it can be passed on. College sign-in can replace it later.
- **Affects:** REQ-1

### DEC-17: Details that change while someone is joining

- **Status:** Approved on 26 December 2026 by the owner.
- **Problem:** an organiser who is alone can still change the time (DEC-9). If that happens in the moment a student presses Join, the student would be in a group with a time they never saw.
- **Options:** show the new details and ask again (chosen), or let the join go through.
- **Why:** it protects the same thing as DEC-9.
- **Affects:** REQ-6, REQ-7

## Technical decisions

### DEC-15: Technology

- **Status:** Approved on 25 December 2026 by the owner. Prices and limits were checked that day.
- **Problem:** the app has to be built, tested, and launched quickly, by one team, without running costs.

| Part | Choice | Why | Main alternative |
|---|---|---|---|
| Application | Next.js 16 with TypeScript, as one app for pages and API | One codebase and one deployment. The form and the server share the same checks | A separate API in FastAPI or Express: two deployments and sign-in across two sites. Django: its admin pages would save work, but the map and search still need a JavaScript part |
| Database | PostgreSQL, on [Neon](https://neon.com/docs/introduction/plans) in Singapore | Transactions, row locks, and exclusion rules are what REQ-8 needs | Supabase: free projects [pause after a week without activity](https://supabase.com/pricing). MongoDB: a weaker fit, because each rule spans several records |
| Database access | Drizzle, with the `pg` driver | Typed, and close enough to SQL for locks and database rules | Prisma: friendlier, but more distance from the locking |
| Sign-in | Better Auth | Tested code instead of our own. Sessions are in our database, so a suspended student is cut off at once | Auth.js, which is now part of Better Auth |
| Place search | [Geoapify](https://www.geoapify.com/pricing/), called from the server | Free for 3,000 searches a day, no card, and results may be stored | Google Places: probably better coverage, but its [terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) forbid other maps and limit storing coordinates to 30 days, and matching needs stored coordinates. Photon: no key, but no guarantee. It is the fallback |
| Map | MapLibre with [OpenFreeMap](https://openfreemap.org/) | Free, no key | Google Maps: needs a billing account |
| Hosting | [Vercel Hobby](https://vercel.com/docs/plans/hobby), with functions in Singapore | Free address, and a deployment for every push | Render: its free service [sleeps after 15 idle minutes](https://render.com/docs/free) |
| Tests | Vitest with a real PostgreSQL in Docker, and Playwright | Simultaneous actions can only be tested against a real database | Mocked tests, which would miss those bugs |

- **Not chosen yet:** how pages are styled. TASK-1 proposes this before using it.
- **How the parts fit together:** API routes check the input, who is signed in, and whether they may do this. They call services, with one function per action. Rules such as matching are plain functions that know nothing about the database or the network. Place search sits behind one interface, so the provider can change without touching matching.
- **One of everything:** one function confirms a student in a group, whether by joining, approval, or creating. One ends a membership, whether by leaving, removal, or suspension. One closes a group, whether cancelled or disabled. One answers "may this student do this?" One settings file holds the limits.
- **Affects:** everything

### DEC-18: Every membership change is one locked transaction

- **Status:** Approved on 26 December 2026 by the owner.
- **Problem:** two students can go for the last seat, or two organisers can approve the same student, at the same moment.
- **Options:** lock the rows involved inside one transaction (chosen), or check first and save afterwards, which leaves a gap between the two.
- **How it works.** Every action runs in the same order: lock, check again on the locked data, apply REQ-8, make the change, save the notifications. If any step fails, nothing is saved.

| Action | Locks | Goes ahead only if |
|---|---|---|
| Join | The student, then the group and any groups being left | The group is open and accepting people, never removed this student, and has the details the student saw. The student agreed to leave exactly the groups that clash |
| Ask to join | The student, then the group | The group is approval-based and accepting people, never rejected or removed this student, has the details the student saw, and has no request waiting from them. The student is not in a group for this journey |
| Create | The student, then any groups being left | The details follow REQ-3 and REQ-5, and the student agreed to leave exactly the groups that clash |
| Approve | The student who asked, then the group | The request is still waiting, the group is accepting people, and the student is not in a group for this journey |
| Reject, withdraw | The student who asked, then the group | The request is still waiting and has not expired |
| Leave, remove | The member, then the group | They are still a member, and the group is active and has not departed. An organiser cannot remove themselves |
| Change date, time, or places | The organiser, then the group | The group is active and has not reached its closing time, nobody else is in it or waiting, the new details follow the rules for a new group, and it would not match another group or request of the organiser |
| Change seats or fare | The group | The group is active and has not departed, and the seats stay within the group size and not below the number of members |
| Change booking, cancel, disable | The group | The group is active and has not departed |
| Suspend | The student, then each of their groups | The student is not suspended, and is not the administrator doing it |
| Lift a suspension | The student | The student is suspended |

- **Details that matter:**
  - The person's permission and suspension are checked again after locking.
  - Several groups are always locked in the same order.
  - Closing a group, starting a booking, and automatic withdrawal can touch other students' requests. They change a request only if it is still waiting, and only a request that really changed produces a notification.
  - The locks are `FOR NO KEY UPDATE`. A reviewer reproduced a deadlock with `FOR UPDATE` on a temporary database, because saving a notification also needs the member's row. If the database still reports a deadlock, the action is tried once more.
- **Affects:** REQ-5 to REQ-13, REQ-17, REQ-19

### DEC-19: The database itself refuses a second seat

- **Status:** Approved on 26 December 2026 by the owner. It has to be proven on Neon in phase 2.
- **Problem:** a bug in our own code must not be able to break the most important rule.
- **Options:** database rules as a second line of defence (chosen), or rely on DEC-18 alone.
- **How it works.** The database refuses more members than seats, two active memberships of one student in one group, and two confirmed memberships of one student for the same journey. The last one is an exclusion rule. Each confirmed membership carries its group's direction, a circle with the search distance around its place, and the search time either side of its departure. Two memberships of one student may not overlap in all three, which is exactly the rule in DEC-4.
- **Details that matter:**
  - The copied values change only when an organiser who is alone changes the group, in the same transaction.
  - Memberships in departed groups are marked as finished before the student is confirmed elsewhere, or changes their group, so that this rule ignores them. The mark changes nothing else.
  - The circles use web-map coordinates with the radius adjusted for latitude, and the code uses the same formula. A flat map centred on the campus was wrong for 38,000 of 300,000 test pairs across India. The adjusted circles were right for all of them.
- **Affects:** REQ-8

### DEC-20: Time decides, not a background job

- **Status:** Approved on 26 December 2026 by the owner.
- **Problem:** groups close and finish by the clock (REQ-12), and stored states can be out of date.
- **Options:** work these states out from the departure time whenever they are needed (chosen), or run a job that updates them.
- **Why:** nothing can be late or forgotten, and free hosting does not need a scheduler. The cost is that no notification can be sent at the moment a request expires, so the student is told the deadline in advance.
- **Affects:** REQ-7, REQ-12, REQ-14
