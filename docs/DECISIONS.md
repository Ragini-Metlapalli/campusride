# Decisions

This document records important product and technical decisions: the alternatives considered, the rationale, the trade-offs, and the status of each decision. The product behaviour that results from a decision is specified in [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md).

"The owner" is the project owner, who approves every decision. "The first draft" is an early version of the requirements, written before these decisions. It is not part of this repository.

## Product decisions

### DEC-1: Phone numbers appear only when a group is settled

- **Status:** Approved on 25 December 2026 by the owner, who asked for phone numbers to be protected.
- **Problem:** members have to be able to contact each other, and CampusRide has no chat of its own. But if every member sees every phone number at once, anyone could join an open group just to read the numbers.
- **Options:**
  - Show numbers only once the group is settled, for example because it is full (chosen). The exact rule is in [REQ-14](PRODUCT_REQUIREMENTS.md#req-14-phone-numbers-and-whatsapp-chat).
  - Show numbers to every member at once: simpler, but open to misuse.
  - Let the organiser paste a WhatsApp group link: an extra step, and it exposes the same numbers.
- **Why:** nobody can join a group while its numbers are visible. The WhatsApp groups that students use today show every number to everyone, so this is already better. It does not prevent every misuse, see [ISSUE-9](KNOWN_ISSUES.md#issue-9-phone-numbers-can-still-be-collected).
- **Affects:** REQ-12, REQ-13, REQ-14

### DEC-2: One seat per student

- **Status:** Approved on 25 December 2026 by the owner.
- **Problem:** in the first draft, a student could ask for several seats. That leaves open who the second person is, and whether the fare is split by person or by seat.
- **Options:** one seat each (chosen), or up to two seats with extra rules for fares and unknown passengers.
- **Why:** seats, fare, and "who is in the cab" stay clear. The cost is that two friends each need an account, and could be separated if only one seat is left.
- **Affects:** REQ-5, REQ-6, REQ-16

### DEC-3: One end of every trip is the campus

- **Status:** Approved on 25 December 2026 by the owner.
- **Problem:** if both ends of a trip can be any place, direction and "same journey" are hard to define exactly.
- **Options:** the campus area at one end (chosen), or any place at both ends.
- **Why:** direction becomes a clear choice, and there is only one place to type. The cost is that trips between two places away from campus are not supported.
- **Affects:** REQ-3, REQ-4, REQ-8

### DEC-4: Compare distance and hours, not dates

- **Status:** Approved on 25 December 2026 by the owner, who asked for hours instead of dates so that nobody has to search twice around midnight.
- **Problem:** "one group per journey" (REQ-8) needs an exact test of whether two groups are the same journey. Distance is tricky: group A can be near B, and B near C, while A is not near C. Comparing dates fails around midnight: 11:45 pm and 12:30 am are close together, but on different dates.
- **Options:**
  - The same-journey limits are twice the search limits (chosen).
  - Smaller same-journey limits: two groups from one search could then both be joined.
  - Compare dates: a student would have to search two dates, and could hold seats on both sides of midnight.
- **Why:** two groups that fit one search can lie on opposite sides of it, so they can be twice the search distance and twice the search time apart, but never more. Doubling both closes every gap with one simple rule. A check of 400,000 random pairs on 25 December 2026 found no exception.
- **Cost:** two different places close to each other, in the same direction and within the time limit, count as one journey. For example, a student cannot have a seat to an exam centre in the morning and another one to a station 3 km from it that evening. Seats to the same exam centre on two mornings in a row are possible, because those trips are further apart than the time limit.
- **Affects:** REQ-4, REQ-8

### DEC-5: Swap groups in one step

- **Status:** Approved on 26 December 2026 by the owner.
- **Problem:** a student who is in a group may find a better one, or want to start their own.
- **Options:**
  - Ask once, then leave and join together (chosen).
  - Refuse until they leave the first group: simpler, but if the new group fills up in between, they lose both.
  - Let them hold both until the new group has members: two groups would count on them at once.
- **Why:** the student can never end up without a group, and never in two groups.
- **Affects:** REQ-9

### DEC-6: The earliest member takes over from the organiser

- **Status:** Approved on 25 December 2026 by the owner.
- **Problem:** the first draft did not say what happens when the organiser leaves. One person's change of plan could leave everyone else stranded.
- **Options:** the member who joined first takes over (chosen), or the organiser has to pick a successor or cancel.
- **Why:** nobody is stranded, and no extra screen is needed.
- **Affects:** REQ-10

### DEC-7: Two labels on a group

- **Status:** Approved on 26 December 2026 by the owner.
- **Problem:** the first draft had one list of statuses for a group. But a group can be full while no cab is booked, so one label cannot say both. The three booking statuses are described in DEC-8. This decision is only about how seats and booking are shown.
- **Options:** two labels (chosen), or one list that the organiser updates by hand.
- **Why:** "3 of 4 seats taken" is counted by the app, so it is never out of date. "Not booked yet, Booking in progress, or Booked" is set by the organiser.
- **Affects:** REQ-13

### DEC-8: The organiser runs the booking

- **Status:** Approved on 25 December 2026 by the owner.
- **Problem:** a group's booking is "Not booked yet", "Booking in progress", or "Booked". The first draft let "an authorised group member" change it, without saying who authorises them.
- **Options:** only the organiser (chosen), or any member.
- **Why:** one person is in charge. Starting the booking also closes the group, so students who are waiting get an answer, and no separate "close" step is needed.
- **Affects:** REQ-13

### DEC-9: Date, time, and places lock when someone joins or asks

- **Status:** Approved on 25 December 2026. The owner asked for this rule.
- **Problem:** people choose a group for its time and place. A later change could make them miss a flight or a train.
- **Options:** lock them as soon as someone else joins or asks to join (chosen), allow changes to the time and tell everyone, or never allow changes.
- **Why:** nobody's plan changes without their agreement, and an organiser who is still alone can fix a mistake. An organiser who needs another time later cancels the group or leaves it.
- **Affects:** REQ-11

### DEC-10: The organiser can remove a member

- **Status:** Approved on 25 December 2026 by the owner.
- **Problem:** anyone can join an open group. Without a way to remove someone, the only remedy would be to cancel the whole group.
- **Options:** the organiser can remove members until departure (chosen), the organiser can remove them only before booking, or only an administrator can remove them.
- **Why:** allowing it only before booking would protect nobody, because the organiser can switch the booking back (REQ-13).
- **Affects:** REQ-11

### DEC-11: Travel periods come last

- **Status:** Superseded by [DEC-28](#dec-28-what-could-come-after-the-first-version) on 28 December 2026. Approved on 25 December 2026 by the owner.
- **Problem:** in the first draft, the MVP (the first version) included travel periods, such as a vacation, that administrators manage. They need their own screens and rules, but do not help a student find or join a group. The assignment for this project asks for the minimum features only.
- **Options:** build them last, as a search filter (chosen), or keep them in the MVP.
- **Why:** students can already search by date and time. Everything else works without them.
- **Affects:** REQ-22

### DEC-12: Dummy accounts for now

- **Status:** Approved on 25 December 2026. The owner asked for dummy student and administrator accounts instead of college sign-in. Extended by [DEC-21](#dec-21-users-can-sign-up-on-the-demo-site).
- **Problem:** building, testing, and showing the app must not depend on college accounts. The college's public mail records point to Microsoft, so signing in with Google could not check college accounts anyway.
- **Options:** dummy accounts, which are ready-made accounts with a password and made-up data (chosen), Google sign-in from the start, which automated tests cannot use, or Microsoft sign-in, which may need the college's permission.
- **Why:** the tests, the demo video, and everyone who tries the app use the same normal sign-in page.
- **Affects:** REQ-1, REQ-2

### DEC-13: Share a group on WhatsApp

- **Status:** Approved on 26 December 2026 by the owner.
- **Problem:** with few groups, most searches find nothing. This is the biggest risk for the product, see [ISSUE-6](KNOWN_ISSUES.md#issue-6-too-few-groups-at-the-start).
- **Options:** a share button that opens WhatsApp with the trip and its link already typed (chosen), or relying on search alone.
- **Why:** it reaches students where they already are, for very little work. The button is an ordinary web link that needs no account and costs nothing. It worked in a browser on 25 December 2026.
- **Affects:** REQ-15

### DEC-14: What an administrator can do

- **Status:** Approved on 25 December 2026 by the owner, who decided on 27 December 2026 to leave it out of the MVP (the first version).
- **Problem:** real students can misuse the app, and someone has to be able to act.
- **Options:** dismiss a report, disable a group, suspend a student, and lift a suspension (chosen), or disable groups only.
- **Why:** this is the minimum that stops a repeat offender and can undo a mistake.
- **Why later:** time is short, and on the demo site, students can find, join, change, and leave a group without it. Before real students use the app, it has to be there, so it belongs to [phase 5](IMPLEMENTATION_PLAN.md#phase-5-ready-for-real-students). Until then, nobody can stop someone else's group or block an account ([ISSUE-27](KNOWN_ISSUES.md#issue-27-misuse-cannot-be-reported-yet)).
- **Affects:** REQ-19

### DEC-16: A separate copy for real students

- **Status:** Approved on 26 December 2026 by the owner. It will be built in phase 5.
- **Problem:** the site that is submitted for the assignment is a demo site. It has shared dummy accounts, including an administrator, and real students must never be exposed to those.
- **Options:**
  - A second copy of the site with an empty database and no dummy accounts. Students sign in with Google, and enter an access code once, which is shared in the college's WhatsApp groups (chosen).
  - One site for both, after deleting the dummy accounts and data.
- **Why:** made-up and real accounts can never mix. The access code does not prove that someone is a student, because it can be passed on. College sign-in can replace it later, if the college allows it ([ISSUE-35](KNOWN_ISSUES.md#issue-35-whether-the-college-allows-a-sign-in-with-its-email)).
- **Affects:** REQ-1

### DEC-17: Details that change while someone is joining

- **Status:** Approved on 26 December 2026 by the owner.
- **Problem:** an organiser who is alone in a group can still change its time (DEC-9). If that happens at the moment a student presses Join, the student would be in a group with a time they never saw.
- **Options:** show the new details and ask again (chosen), or let the join go through.
- **Why:** as in DEC-9, nobody gets a changed plan without their agreement.
- **Affects:** REQ-6, REQ-7

### DEC-21: Users can sign up on the demo site

- **Status:** Approved on 26 December 2026 by the owner.
- **Problem:** with dummy accounts only, nobody can try the site before getting a password from the owner, and every additional student needs a change in the code.
- **Options:**
  - A sign-up page in addition to the dummy accounts (chosen).
  - More dummy accounts only: no new page, but users still have to ask for a password.
- **Why:** everyone who gets the link can try everything at once, with a student account of their own. New accounts get a made-up phone number, so that nobody can message a stranger (REQ-2). The cost is that anyone can create accounts, see [ISSUE-19](KNOWN_ISSUES.md#issue-19-anyone-can-create-accounts-on-the-demo-site). This sign-up exists only on the demo site. Real students sign in with Google ([DEC-16](#dec-16-a-separate-copy-for-real-students)).
- **Affects:** REQ-1, REQ-2, REQ-23

### DEC-22: A built-in list of common places

- **Status:** Approved on 26 December 2026 by the owner, as a shortcut and a fallback, on the condition that the place search itself works as well.
- **Problem:** most trips go to the same few places, and students type "airport" or "majestic" for them, not a full name.
- **Options:**
  - A list of 13 places in the app, such as the airport, the railway stations, and the bus terminals, with the other names that people use for them (chosen). If the typed text fits a place on the list, that place appears at once, and what else the place search finds is added below it.
  - The place search alone: nothing to maintain. In a trial with 32 typical searches (see DEC-15), it suggested the right place in 31 cases. But it needs one to three seconds, and it missed "satellite bus stand". With the list in front of it, the right place was among the suggestions every time.
  - Another service, such as Google Places: probably better results, but its terms do not fit, see [DEC-15](#dec-15-technology).
- **Why:** the usual trips need one word and no waiting, and still work when the place search is down or has reached its limit. The cost is a short list that has to be kept up to date by hand.
- **Affects:** REQ-3

### DEC-23: Open pages update themselves

- **Status:** Approved on 26 December 2026 by the owner, on the condition that nobody notices the update itself, only the new data.
- **Problem:** seats change while students are looking at them. A page that stays as it was offers seats that are gone, and an organiser does not notice that someone has joined.
- **Options:**
  - The pages that show seats, which are the results, the page of a group, and My trips, load their data again every ten seconds, as long as someone is looking at them (chosen). They stop after ten minutes without a sign of life, and go on when the student comes back. A page that is a form or asks a question does not do this, because an update could throw away what someone is entering, or change what they are reading. The form above the results keeps what was entered, because the address of the results stays the same while someone fills it in. The list of notifications updates itself in the same way. The bell is on every page, and only asks for its number.
  - Only when the student loads the page again: the simplest, but what the page shows can be wrong for a long time. Joining would still be safe, because the server checks everything again.
  - The server sends each change at once: the fastest, but it needs a server that runs all the time, or another service.
- **Why:** everyone sees the same seats, with very little code. Only what has changed is drawn again. Without a connection, the page stays as it is, says so, and catches up afterwards. By default, Next.js would load the whole page again in that case, and the browser would show its own error, so the setting `useOffline` in `next.config.ts` is switched on. It is still experimental, and tests cover what is used of it. For the same reason, a page first asks `/api/alive` whether the site and its database can answer, and leaves everything as it is if they cannot. If the database fails in the short moment after that, the page says that something went wrong, and "Try again" brings it back.
- **Cost:** the free database stays awake while someone is looking at a page, see [ISSUE-14](KNOWN_ISSUES.md#issue-14-free-services-have-limits). With each update, Next.js also loads the pages behind the visible links in advance again. Results with three groups send eleven small requests every ten seconds, two of them for the bell. While a page is brought up to date, by itself or after a button, a link only opens when that is done. This is only noticeable on a very slow connection. In one rare case, input can still get lost: when the server fails to answer an update that is already on its way, while the form above the results is open.
- **Affects:** REQ-4, REQ-6, REQ-18

### DEC-24: Only an organiser chooses the exact spot on campus

- **Status:** Approved on 26 December 2026 by the owner, who had asked whether the pin at the campus end is needed, because it confuses people.
- **Problem:** a trip from campus starts at the campus. A pin that can be moved there raises a question that most people do not have.
- **Options:**
  - A search always counts from the centre of the campus. Someone who starts a group can change the spot, and so can an organiser who is still alone in it (REQ-11), because groups do meet at a gate or a hostel. An info button explains it in every form. Wherever a group is shown, in the results, on its own page, and in My trips, it says how far from campus the group meets (chosen).
  - A pin in both forms, as before: more exact distances in a search, but one more decision for everyone.
  - No pin at all: the simplest, but a group could not say where on campus it meets.
- **Why:** most people go from the campus itself. Whoever organises a group knows where it meets, and everyone else only has to read it.
- **Affects:** REQ-3, REQ-4

### DEC-25: Every step that others notice has a page of its own

- **Status:** Approved on 26 December 2026 by the owner, on the condition that every feature stays easy to find and that it is never too much at once.
- **Problem:** leaving, removing someone, cancelling, booking, and switching affect other people, and most of them cannot be undone. In a list with buttons, a second tap can hit the button of another person, because the list has moved in the meantime.
- **Options:**
  - One card on the page of the group lists everything that someone can do with it, one line each. A line only appears when it makes sense. It leads to a page that says what happens and to whom, with one button for it and one that changes nothing (chosen). Switching starts at another group, so the page of that group leads to its question, and the form for a new group asks it in place.
  - A button next to each member, as in the list of requests: one tap less, but on a phone there is no room for a name, "Chat", and "Remove".
  - A dialog on top of the page: Back would leave the page instead of closing it, and the page behind it goes on changing.
- **Why:** such a page has no list of buttons that could move, and it does not update itself, so nothing changes while someone reads it. The server checks everything again. If something has changed that matters, it asks once more, and a tap that is already on its way does not count as an answer.
- **Affects:** REQ-9, REQ-10, REQ-11, REQ-13

### DEC-26: The words on the site

- **Status:** Approved on 26 December 2026 by the owner, who asked for simpler words after seeing the screens of phase 4, and wanted the options to be reviewed first. An independent reviewer who read every text on the site helped to choose them. The owner confirmed the final list on 27 December 2026.
- **Problem:** the first texts spoke of cabs, groups, and organisers. A cab can also be an auto, and it is not booked in the app. "Arjun Menon's cab" sounded as if Arjun were the driver. "Nobody else can join" confused people who had joined already.
- **Decision:** the documents keep the exact terms, and the site uses the words below. The code follows the documents, except that it says "switching" for swapping, and "ride" for a group that someone is in.

| In the documents | On the site | Not used, and why |
|---|---|---|
| Group | A ride. A "trip" is where and when someone goes, as in "My trips" | "Cab", because it can be an auto. "Group", because it sounds like a chat |
| Organiser | No title. Someone "manages this ride", and in a list it is "With Arjun Menon" | "Organiser", because it is stiff. "Host", because in India it is used for people who rent out their car |
| Creating a group | "Create a ride" | "Start a ride", because in taxi apps this is what the driver does |
| A group that takes nobody new | "New people can't join" for those who are in it. Everyone else reads the reason, such as "This ride is full" | "Nobody else can join" |
| Phone numbers of a settled group | "Call or message each other". Before joining, everyone also reads who will see their number, and when | |
| Swapping | "Switch to this ride" | |
| Approving and rejecting a request | "Accept" and "Decline" | |
| Withdrawing a request | "Cancel request". The organiser then reads "Cancelled" | |
| Open and approval-based groups | "Anyone" and "People I accept" can join | |

- **Trade-off:** the documents and the site use different words for the same thing. The documents need exact terms, and a student should not have to learn any.
- **Affects:** every page and notification

### DEC-27: The name of a place follows its pin

- **Status:** Approved on 28 December 2026 by the owner, who had moved the pin in a test on a phone, seen that the name did not change, and asked that the two always fit together.
- **Problem:** the pin of a place could be moved any distance, and the place kept the name that was chosen first. So a ride called "Kempegowda International Airport" could be in another town. A search for the airport did not find it.
- **Options:**
  - Look up what is at the new spot. While the pin is still at the place, put it in front of the known name, such as "Terminal 2, Kempegowda International Airport". Further away, use the road and the area (chosen). Until the answer is there, or if there is none, the name says how far away the spot is, such as "5 km from Kempegowda International Airport". So the name is right from the first moment, and almost nobody has to wait or to type one.
  - Always use the name of what is next to the pin: exact, but at the airport this can be "Starbucks", and nobody looks for a ride to a café.
  - Keep the pin close to its place: simpler, but then nobody can use the map to choose a spot whose name they do not know.
- **Why up to half the search distance:** two students who both go to "the airport" are then never further apart than a search reaches, wherever each of them has put the pin. So they always find each other. A test tries this with thousands of random pairs.
- **When a ride is edited:** the form only knows the saved name. One with a comma, such as "100 Feet Road, Indiranagar", counts as an address, and makes way for the new one. Every other name counts as a place that people know.
- **Cost:** every move asks the place search one question, and counts as a search. Some names in the open map data are unusual, such as "Restricted Lane".
- **Affects:** REQ-3, REQ-4

### DEC-28: What could come after the first version

- **Status:** Approved on 28 December 2026 by the owner. It replaces [DEC-11](#dec-11-travel-periods-come-last).
- **Problem:** the requirements left out chat, payments, booking a cab, ratings, live fares, and calendar integration on purpose, without saying whether they could come later. The first draft had allowed it. Travel periods were planned last, and only as a search filter (DEC-11).
- **Options:**
  - Most of what was left out can come later, and belongs to the [future scope](PRODUCT_REQUIREMENTS.md#future-scope). Sign-in with the college email, travel periods, and reports come first (chosen).
  - Plan only a few later features, such as travel periods and an email for urgent notifications, and leave the rest out for good: a clear limit, but it would rule out features that students may want one day.
- **Why:** the first version only has to help students find each other. Chat, payments, and booking a cab could wait, because WhatsApp and cab apps already offer them. That is no reason to rule them out for later. The three features that come first were already part of the first draft.
- **Travel periods:** they are not in the first version, because students can already search by date and time. Later, the app assigns the groups to their period, and shows them first before the period starts (REQ-22). A search filter would only help students who find it and choose a period.
- **What stays the same:** reports and a separate copy of the site have to be ready before real students use the app ([DEC-14](#dec-14-what-an-administrator-can-do), [DEC-16](#dec-16-a-separate-copy-for-real-students)). Live vehicle tracking, guaranteed fares, automatic dispute handling, and invite-only groups stay left out ([MVP scope](PRODUCT_REQUIREMENTS.md#mvp-scope)).
- **Still open:** whether the college allows the sign-in ([ISSUE-35](KNOWN_ISSUES.md#issue-35-whether-the-college-allows-a-sign-in-with-its-email)), and three details of travel periods, above all where students see their groups ([ISSUE-36](KNOWN_ISSUES.md#issue-36-where-students-see-the-groups-of-a-travel-period)).
- **Affects:** REQ-1, REQ-19, REQ-22, and the future scope

## Technical decisions

### DEC-15: Technology

- **Status:** Approved on 25 December 2026 by the owner. Prices and limits were checked that day. The owner chose the styling on 26 December 2026.
- **Problem:** the app has to be built, tested, and launched quickly, by one team, without running costs.

| Part | Choice | Why | Main alternative |
|---|---|---|---|
| Application | Next.js 16 with TypeScript, as one app for pages and API | One codebase and one deployment. The form and the server share the same checks | A separate API in FastAPI or Express: two deployments and sign-in across two sites. Django: its admin pages would save work, but the map and search still need a JavaScript part |
| Database | PostgreSQL, hosted by [Neon](https://neon.com/docs/introduction/plans) in Singapore | Transactions, row locks, and exclusion rules are what REQ-8 needs | Supabase: free projects [pause after a week without activity](https://supabase.com/pricing). MongoDB: a weaker fit, because each rule spans several records |
| Database access | Drizzle, with the `pg` driver | Typed, and close enough to SQL for locks and database rules | Prisma: friendlier, but more distance from the locking |
| Sign-in | Better Auth | A tested library instead of our own code. Sessions are in our database, so a suspended student is cut off at once | Auth.js, which is now part of Better Auth |
| Styling | Tailwind CSS 4 | One set of colours and sizes for all pages, written next to what it styles. Next.js supports it directly | CSS Modules: no extra package, but a separate style file for every component. A component library: ready-made parts, but heavier, and harder to give a look of its own |
| Place search | [Geoapify](https://www.geoapify.com/pricing/), called from the server | Free for 3,000 questions a day, no credit card needed, and results may be stored | Google Places: probably better coverage, but its [terms](https://cloud.google.com/maps-platform/terms/maps-service-terms) forbid other maps and limit storing coordinates to 30 days, and matching needs stored coordinates. Photon: needs no key, but gives no guarantee that it is available. If the place search is down, students use the built-in list and the pin on the map instead ([DEC-22](#dec-22-a-built-in-list-of-common-places)) |
| Map | MapLibre with [OpenFreeMap](https://openfreemap.org/) | Free, and needs no key | Google Maps: needs a billing account |
| Hosting | [Vercel Hobby](https://vercel.com/docs/plans/hobby), with functions in Singapore | Free address, and a deployment for every push to the main branch | Render: its free service [sleeps after 15 idle minutes](https://render.com/docs/free) |
| Tests | Vitest with a real PostgreSQL in Docker, and Playwright | Simultaneous actions can only be tested against a real database | Mocked tests, which would miss those bugs |

- **How the parts fit together:** API routes check who is signed in and what was sent. They call services, with one function per action. A service first locks what it needs, and only then checks whether this person may do it ([DEC-18](#dec-18-every-membership-change-is-one-locked-transaction)). Rules such as matching are plain functions that do not use the database or the network. Place search sits behind one interface, so the provider can be replaced without changing the matching. How the service is asked matters: Geoapify has one way to search for the beginning of a name and one for whole words, and it may decide by itself what kind of place is meant. For "majestic", it chose a suburb of Chennai and gave no other answer. So the app asks both ways, and a third time only for places with a name of their own, all at the same moment. It sorts the answers by distance, with important places counting as closer. In a trial with 32 typical searches on 26 December 2026, the right place was first in 27 cases, and among the five suggestions in 31. With the beginning of the name alone, it was first in 19, and among them in 22.
- **Each job has one place in the code:** one function confirms a student in a group, whether by joining, approval, or creating. One ends a membership, whether by leaving, removal, or suspension. One closes a group, whether cancelled or disabled. One decides what the page of a group shows of the people in it (`visibleTo`), and the list of notifications has a rule of its own for names. One lets only the organiser change a group (`lockOwnGroup`), and one lets only the organiser answer a request (`lockRequest`). One settings file holds the limits.
- **Affects:** everything

### DEC-18: Every membership change is one locked transaction

- **Status:** Approved on 26 December 2026 by the owner.
- **Problem:** two students can try to take the last seat, or two organisers can approve the same student, at the same moment.
- **Options:** lock the rows involved inside one transaction, which is saved as a whole or not at all (chosen), or check first and save afterwards, which leaves a gap between the two.
- **How it works.** Every action runs in the same order: lock, check again on the locked data, apply REQ-8 (one group per journey), make the change, save the notifications. If any step fails, nothing is saved.

| Action | Locks | Goes ahead only if |
|---|---|---|
| Join | The student, then the group and any groups being left | The group is open and accepting people, never removed this student, and has the details the student saw. The student agreed to leave exactly the groups that clash |
| Ask to join | The student, then the group | The group is approval-based and accepting people, never rejected or removed this student, has the details the student saw, and has no request waiting from them. The student is not in a group for this journey |
| Create | The student, then any groups being left | The details follow REQ-3 and REQ-5. The student agreed to leave exactly the groups that clash, and knows how many of their waiting requests end with it |
| Approve | The student who asked, then the group | The student's latest request is still waiting, the group is accepting people, and the student is not in a group for this journey |
| Reject, withdraw | The student who asked, then the group | The student's latest request is still waiting and has not expired |
| Leave, remove | The member, then the group | They are still a member, and the group is active and has not departed. Someone who leaves has read what it does: whether a booking has started, and whether someone takes over or the group ends. An organiser cannot remove themselves |
| Change date, time, places, seats, or fare | The organiser, then the group | The group is active and has not reached its closing time, nobody else is in it or waiting, the new details follow the rules for a new group, and the group would not be for the same journey as another group or request of the organiser. For the seats and the fare, it is enough that the group is active and has not departed, and that the seats stay within the group size and not below the number of members |
| Change booking, cancel, and from phase 5 on, disable | The group | The group is active and has not departed. An organiser who cancels has read the names of everyone who would lose their seat |
| Suspend (phase 5) | The student, then each of their groups | The student is not suspended, and is not the administrator doing it |
| Lift a suspension (phase 5) | The student | The student is suspended |

- **Details that matter:**
  - Whether the person may do this is checked only after locking, on the locked data. In phase 5, the check for a suspension is added there.
  - Several groups are always locked in the same order.
  - Closing a group and starting a booking end requests of students who are not locked. Automatic withdrawal ends requests of the confirmed student in groups that are not locked. They change a request only if it is still waiting, and only a request that really changed produces a notification.
  - The locks are `FOR NO KEY UPDATE`. The stronger `FOR UPDATE` led to a deadlock in a test on a temporary database: two actions waited for each other, because saving a notification also needs the member's row. If the database still reports a deadlock, the action is tried once more.
- **Affects:** REQ-5 to REQ-13, REQ-17, REQ-19

### DEC-19: The database itself refuses a second seat

- **Status:** Approved on 26 December 2026 by the owner. Proven the same day on Neon, where the live database is hosted, on temporary copies without any data: 17 checks for the seats, over a direct connection and through Neon's connection pooler, and five for the requests of phase 3. They covered every rule below, also with many people at the same moment, and all of them passed.
- **Problem:** a bug in our own code must not be able to break the most important rule.
- **Options:** database rules as a second line of defence (chosen), or rely on DEC-18 alone.
- **How it works.** The database refuses more members than seats, two active memberships or two waiting requests of one student in one group, and two confirmed memberships of one student for the same journey. The last one is an exclusion rule, a PostgreSQL feature that refuses overlapping entries. Each confirmed membership carries its group's direction, a circle with the search distance around its place, and the search time either side of its departure. Two memberships of one student may not overlap in all three, which is exactly the rule in DEC-4.
- **Details that matter:**
  - These values are copied from the group. They change only when an organiser who is alone changes the group, in the same transaction.
  - Memberships in departed groups are marked as finished before the student is confirmed elsewhere, or changes their group, so that this rule ignores them. The mark changes nothing else.
  - More members than seats are refused by a trigger, which is a function that the database runs after each new membership and after each change to the number of seats. It locks the group before it counts.
  - The exclusion rule and the trigger are in the migration `drizzle/0002_membership_rules.sql`, because Drizzle cannot describe them in `schema.ts`. The other rules are in `schema.ts`.
  - The code compares the circles exactly as PostgreSQL does, including the millimetre that it allows for rounding. An earlier version compared distances instead, and disagreed with the database about 1 of 200,000 random pairs. If the code lets something through that the database refuses, a student sees an error instead of a clear message.
  - The circles use web-map coordinates with the radius adjusted for latitude, and the code uses the same formula. A flat map centred on the campus was wrong for 38,000 of 300,000 test pairs across India. The adjusted circles were right for all of them.
- **Affects:** REQ-8

### DEC-20: Time decides, not a background job

- **Status:** Approved on 26 December 2026 by the owner.
- **Problem:** groups close and finish by the clock (REQ-12), and stored states can be out of date.
- **Options:** work these states out from the departure time whenever they are needed (chosen), or run a background job that updates them.
- **Why:** nothing can be late or forgotten, and no scheduler is needed on the free hosting. The cost is that no notification can be sent at the moment a request expires, so the student is told the deadline in advance.
- **Affects:** REQ-7, REQ-12, REQ-14
