# Test Plan

This document lists test scenarios and edge cases with their expected results, and records the actual results of the tests that have been run. Problems that remain unresolved after testing belong in [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

## How to read this

- **Rule** tests call the code directly, without a browser. They run against a separate PostgreSQL in Docker, never against a live database.
- **Browser** tests use a local copy of the site in Chromium, as a person would, signed in with the dummy accounts, on a computer and at the size of a phone. The map, the place search, and WhatsApp are replaced, so that the tests do not depend on other services. TEST-106 runs them in other browsers.
- **Phone** tests are done by hand in a phone's browser, on the deployed site.
- **By hand** means that someone, or a script of its own, went through the steps once. These tests are not part of `npm run check`.
- **Phase** refers to [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md). A test with several phases covers something that grows from phase to phase, and each phase runs its own part.
- **Result** is "Not run", or the outcome with its date, how it was run, and what was seen.
- `npm run check` runs every automated test in Chromium, also those of all earlier phases. A date in the tables belongs to the phase that added the test. The last complete run was on 27 December 2026, in phase 6: 433 rule tests and 259 browser tests, all passed. In the run before it, one browser test failed, because it went on before the page had answered. It waits for the answer now.

After every test with simultaneous actions, the number of seats taken must equal the number of confirmed members.

## Scenarios

### The whole journey

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-97 | New students go through everything that exists, in one run: from the landing page and signing up to the newest feature, with the mistakes that people make on the way | Every step leads to the next one, nothing has to be loaded again by hand, and everything is still there after signing in again | Browser | 2, 3, 4, 5, 6 | Phase 2: pass on 26 December 2026 with `npm run check`. Four new students: one starts a group for three and shares it, two take the free seats, and one comes too late. On the way: a password that is too short, a form that is only half filled in, a fare in words, pressing a button twice, a second group for the same trip, and signing out and in again. The same was also tried by hand, with the real map and the real place search, on a computer and at the size of a phone, with two tabs at once and with a lost connection. Phase 3: pass on 26 December 2026 with `npm run check`. Two students asked to join the way back. The organiser accepted one and declined the other, and all three open pages showed it by themselves. Phase 4: pass on 27 December 2026 with `npm run check`. One student switches to a better ride, the organiser of the old one moves the time and then cancels, a full ride is booked, and an organiser hands over by leaving. On the live site, the features of phase 4 were tried on the same day, with three dummy accounts. Phase 6: pass on 27 December 2026 with `npm run check`, and on the live site, first with the version of phase 4 and then with the one of phase 6 (TEST-107). Phase 5: not run |

### Signing in and profile

Covers [REQ-1](PRODUCT_REQUIREMENTS.md#req-1-signing-in) and [REQ-2](PRODUCT_REQUIREMENTS.md#req-2-profile).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-1 | A dummy student signs in, closes the browser, comes back, and then signs out | Still signed in after coming back, with the same profile. After signing out, they have to sign in again | Browser | 1 | Pass on 26 December 2026 with `npm run check`. A browser that keeps its data in a folder was closed and opened again: still signed in, with the same profile. After signing out, the profile asked to sign in. The seven days were checked by moving the last visit into the past |
| TEST-2 | Sign in with a wrong password, then with an unknown email address, then keep trying | Both are refused with the same message. After the limit, attempts are blocked, and the message says when to try again | Rule, browser | 1 | Pass on 26 December 2026 with `npm run check`. Both got the same answer. Attempt 21 within a minute was blocked, also with the right password, and the message gave the seconds. Of 35 attempts at the same moment, exactly 20 got through. A steady 12 a minute for five minutes was never blocked. The limit also held on the live site, although every attempt there claimed to come from a different address |
| TEST-3 | Open a page, and call the API, while signed out | The page sends them to sign in, and then on to where they wanted to go. The API refuses. No data is returned | Rule, browser | 1 | Pass on 26 December 2026 with `npm run check`. The profile and unknown addresses led to the sign-in page, and signing in led on to them. The API answered 401 with nothing but a message |
| TEST-4 | Sign up through the API, and ask for the administrator role, a real phone number, and an ID of one's own | The account is an ordinary student's, with a phone number that cannot exist. Before DEC-21 introduced the sign-up, the expected result was that every sign-up is refused | Rule | 1 | Pass on 26 December 2026 with `npm run check`. Everything that was sent along was dropped |
| TEST-5 | Check every phone number in the demo data | None of them can be a real Indian mobile number | Rule | 1 | Pass on 26 December 2026 with `npm run check`. All twelve numbers have 10 digits and start with 0 |
| TEST-6 | A dummy account tries to change its profile | The page offers no way to do it, and the API refuses | Rule, browser | 1 | Pass on 26 December 2026 with `npm run check`. The page has no field, button, or link for it. Every address of Better Auth except signing up, in, and out answered 404, and the profile stayed the same |
| TEST-7 | Run the demo data script twice, and then against a database that is not marked as a demo database | The first two runs give the same data, and the mark is still there. In the third, the safety check stops the script, and nothing changes | Rule | 1 | Pass on 26 December 2026 with `npm run check`. Both resets gave the same people and kept the mark. Without the mark, the reset refused, and every row stayed as it was |
| TEST-96 | A student signs up, signs out, and signs in again. Then someone tries an email address that is taken, a password that is too short, and a name that is missing or contains code | The first works from start to finish. The others are refused with a message that says what to change, the form keeps the input, and nothing is saved | Rule, browser | 1 | Pass on 26 December 2026 with `npm run check`. 19 kinds of wrong input were refused, and 13 names in many languages accepted. Of five sign-ups with one address at the same moment, one got through. A failure halfway left nothing behind. The account behind a taken address stayed as it was. Signing up, out, and in also worked on the live site, on a computer and at the size of a phone |

### Real students

Covers [REQ-1](PRODUCT_REQUIREMENTS.md#req-1-signing-in) and [REQ-2](PRODUCT_REQUIREMENTS.md#req-2-profile).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-8 | On the copy for real students, sign in with Google and the access code, sign in again, and try a dummy account | The first works. The code is asked for only once. The dummy account does not exist there | Phone | 5 | Not run |
| TEST-9 | Enter a wrong access code, then keep guessing | Refused, then blocked for a while. Nothing in the app can be opened | Rule | 5 | Not run |
| TEST-10 | A real student without a phone number joins a group | They are asked for a number first, and told who will see it and when. A number that is too short or starts with 0 is refused | Rule, browser | 5 | Not run |

### Permissions and privacy

Covers [REQ-20](PRODUCT_REQUIREMENTS.md#req-20-privacy).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-11 | A student calls each organiser action on someone else's group, and each administrator action | Every call is refused and nothing changes | Rule | 3, 4, 5, 7 | Phase 3: pass on 26 December 2026 with `npm run check`, for approving and rejecting. For everyone else, it was as if there were no such request. Phase 4: pass on 27 December 2026 with `npm run check`, for cancelling, removing, changing, and booking, and for a former organiser. The pages for it lead to the group. Later phases: not run |
| TEST-12 | Group details are requested by an outsider, by a former member, by a member before the group is settled, and by a member after the contact time | No phone numbers in any response. No member names in the first two | Rule | 2, 4 | Phase 2: pass on 26 December 2026 with `npm run check`. Neither the data of the server nor the page as it was sent held a number, or the name of a member who is not the organiser. Members saw the numbers from the closing time until 24 hours after departure. Phase 4: pass on 27 December 2026 with `npm run check`. Whoever had left saw no name but the organiser's any more, not in old notifications, and not after pressing Back |

### Entering a trip

Covers [REQ-3](PRODUCT_REQUIREMENTS.md#req-3-entering-a-trip).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-13 | Pick a suggestion, drag the pin, create the group, reload | The saved position is where the pin was dropped | Browser | 2 | Pass on 26 December 2026 with `npm run check`. In the database, the place was within 5 m of where the pin was dropped, and the page of the group was the same after loading it again |
| TEST-14 | Create a group that leaves in 30 minutes, with no place, with a place inside the campus area, and with the campus pin outside it | A specific message next to each field. Nothing is saved, and the form keeps the input | Rule, browser | 2 | Pass on 26 December 2026 with `npm run check`. The form and the API refused each case next to its field. Nothing was saved, and the form kept the input |
| TEST-15 | The place search provider is down | A message appears, and the student can place the pin by hand and name it | Browser | 2 | Pass on 26 December 2026 with `npm run check`. With the place search answering 503, a message appeared, and the pin was set by hand, with a mouse and with the keyboard alone. A provider that is slow, refuses, or answers nonsense counts as down |
| TEST-112 | Move the pin of a place that was chosen from the list: a little, far away, back, and again before the name is there. Also with a spot that nobody knows, without an answer, and with a name that the student has typed | The name in the field always fits the pin, and the form says how far the pin was moved. The pin stays under the finger, nothing on the page jumps, and no wrong or empty name is sent | Rule, browser | 6 | Pass on 28 December 2026 with all steps of `npm run check`, and in Firefox and in WebKit at the size of an iPhone. In more than 10,000 random pairs of pins that both kept the name of the airport, a search from one always found the other. Also tried by hand with the real map and the real place search, at the size of a phone: 100 m from its place, the airport was called "Starbucks, Kempegowda International Airport", and 5 km away "IVC Road, Singarahalli" |
| TEST-113 | An organiser moves the pin of their ride a little, and then far away. After each change, another student searches for the first place | The ride has a name that fits its place. The search finds it as long as it is still there | Browser | 6 | Pass on 28 December 2026 in the same runs, for a common place, another one, and an address, also if "Save" is pressed before the new name is there. Then the ride is called "1.1 km from Kempegowda International Airport" |
| TEST-16 | Run the server in another time zone and create a group for 11:45 pm | The group leaves at 11:45 pm Indian time | Rule | 2 | Pass on 26 December 2026 with `npm run check`. Tried with the server in UTC, New York, and Auckland |
| TEST-89 | Enter a time in the past, a date that does not exist, a departure a year ahead, a place 600 km away, and typed text without choosing a place | Each is refused with a message next to its field, in a search as well as when creating a group. The form does not offer past dates | Rule, browser | 2 | Pass on 26 December 2026 with `npm run check`. Each was refused next to its field, in a search and when creating a group. The date field offers today until six months ahead |
| TEST-90 | Departure is far enough away when the form is opened, but not any more when it is sent. The clock of the device is wrong | Refused by the server's clock. The form keeps the input | Rule, browser | 2 | Pass on 26 December 2026 with `npm run check`. With the clock of the device 300 days ahead, everything worked as usual. A group that had become too late on its way to the server was refused, and the form kept the input |

### Finding groups

Covers [REQ-4](PRODUCT_REQUIREMENTS.md#req-4-finding-groups).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-17 | Groups 10, 40, and 90 minutes away, and one 10 minutes away whose place is 1 km from the student's | Listed in this order: 10 minutes, 10 minutes and 1 km, 40 minutes, 90 minutes. Each gives its reasons and seats left | Rule | 2 | Pass on 26 December 2026 with `npm run check`. The place 1 km away also had its pickup 300 m away. Both distances were shown |
| TEST-18 | Search from campus when only a group to campus exists, for the same place and time | Not shown | Rule | 2 | Pass on 26 December 2026 with `npm run check` |
| TEST-19 | Places 1.9 km and 2.1 km away | The first is shown, the second is not | Rule | 2 | Pass on 26 December 2026 with `npm run check`. Tried in several directions from the place |
| TEST-20 | Search for 11:45 pm when a group leaves at 12:30 am the next day | Shown as a close match, and the next day is clearly marked | Rule, browser | 2 | Pass on 26 December 2026 with `npm run check`. "Next day" stood next to the time |
| TEST-21 | Groups 7 hours 50 minutes and 8 hours 10 minutes away | The first is listed under "Other times". The second is not shown | Rule | 2 | Pass on 26 December 2026 with `npm run check` |
| TEST-22 | Groups that are full, past their closing time, booking, cancelled, or disabled, or that rejected or removed the student | None are shown | Rule | 2, 3, 4, 5 | Phase 2: pass on 26 December 2026 with `npm run check`. Full groups and groups past their closing time were not shown. Phase 3: pass on 26 December 2026 with `npm run check`, for groups that rejected the student. Phase 4: pass on 27 December 2026 with `npm run check`, for groups that are booking or cancelled, or that removed the student. Later phases: not run |
| TEST-23 | Search again while in a group for the same journey, and search when nothing fits | The first says so and links to that group. The second says so and offers to create one | Browser | 2 | Pass on 26 December 2026 with `npm run check` |

### Open groups

Covers [REQ-5](PRODUCT_REQUIREMENTS.md#req-5-creating-a-group) and [REQ-6](PRODUCT_REQUIREMENTS.md#req-6-joining-an-open-group).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-24 | Create an open group, then another student joins it | The organiser has a seat from the start. The student is confirmed at once, and one seat fewer is free | Browser | 2 | Pass on 26 December 2026 with `npm run check`. The page of another member showed the new member by itself after ten seconds |
| TEST-25 | Join the last seat | The group shows as full, and takes nobody else | Rule | 2 | Pass on 26 December 2026 with `npm run check` |
| TEST-26 | Ten students join the last seat at the same moment | Exactly one is confirmed. Nine are told the group is full | Rule | 2 | Pass on 26 December 2026 with `npm run check`. Twelve rounds with ten students each: one got in, nine were told. In the browser, two students pressed Join together. The one who was too late was told, and shown another group for that night. Five rounds also worked on Neon, on a temporary database |
| TEST-27 | One student presses Join twice quickly | One membership | Rule | 2 | Pass on 26 December 2026 with `npm run check`. Ten rounds, and both answers said that it worked |
| TEST-98 | A student starts 14 groups for different days at the same moment. Later, someone else starts one, and the first student tries again, before and after 24 hours have passed | Ten are created, and four are refused with a message. Others are not affected. After 24 hours, it works again | Rule | 2 | Pass on 26 December 2026 with `npm run check` |

### Details that change while joining

Covers [REQ-6](PRODUCT_REQUIREMENTS.md#req-6-joining-an-open-group) and [REQ-7](PRODUCT_REQUIREMENTS.md#req-7-asking-an-approval-based-group).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-28 | The organiser changes the time while a student is joining or asking | If the change came first, the student sees the new details and is asked again. If the student came first, the change is refused | Rule | 4 | Pass on 27 December 2026 with `npm run check`. 32 rounds in which the time or the fare changed at that moment. Whoever came too late read that something had changed, and got in with the next press. On an open page, a change that arrived by itself was announced. A tap at the very moment of a change did not count for the new details |

### Approval-based groups

Covers [REQ-7](PRODUCT_REQUIREMENTS.md#req-7-asking-an-approval-based-group).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-29 | Ask to join, then get approved | The student is told the deadline and what the organiser will see. The organiser sees the name and email address. After approval, the student is confirmed and told | Browser | 3 | Pass on 26 December 2026 with `npm run check`. The page said who decides, what they see, and until when. Both open pages showed the answer by themselves |
| TEST-30 | A student calls the API directly to join an approval-based group, without asking first | Refused. The student is not confirmed | Rule | 3 | Pass on 26 December 2026 with `npm run check` |
| TEST-31 | Reject a student who has other requests waiting | Only this request is rejected. The others keep waiting | Rule | 3 | Pass on 26 December 2026 with `npm run check` |
| TEST-32 | Approve when the group is full | Refused with a message. The request keeps waiting | Rule | 3 | Pass on 26 December 2026 with `npm run check`. When a seat became free, the request could still be approved |
| TEST-33 | A rejected student asks again, and a student who withdrew asks again | The first is refused, the second is accepted | Rule | 3 | Pass on 26 December 2026 with `npm run check` |
| TEST-34 | One student presses the button to ask twice quickly | One request | Rule | 3 | Pass on 26 December 2026 with `npm run check`. 15 rounds, and both answers said that it worked |
| TEST-35 | Two different students are approved for the last seat at the same moment | Exactly one is confirmed. The other request keeps waiting | Rule | 3 | Pass on 26 December 2026 with `npm run check`. 20 rounds |
| TEST-36 | One request is approved and rejected at the same moment | One of the two takes effect. A seat is taken only if it was approved | Rule | 3 | Pass on 26 December 2026 with `npm run check`. 20 rounds, and both outcomes occurred |
| TEST-99 | An organiser answers several requests one after the other, presses twice on the same spot, loses the connection once, and fills the cab, on phones and on a computer | Each press answers the person whose button it was, because no button moves | Browser | 3 | Pass on 26 December 2026 with `npm run check`. At nine widths from 320 to 1280 pixels, every button kept its place, also with a very long name and address, next to a message, after an update, and when the cab was full. A request that appeared under the finger was not answered |

### One group per journey

Covers [REQ-8](PRODUCT_REQUIREMENTS.md#req-8-one-group-per-journey).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-37 | A member calls the API directly to join and to create another group for the same journey, without having agreed to a swap | Both are refused, with a link to their group | Rule | 2 | Pass on 26 December 2026 with `npm run check`. Nothing was saved |
| TEST-38 | Two groups 3.8 km and 15 hours apart both fit one search. The student joins one, then tries the other | They count as the same journey. The same holds when the places are hundreds of km from the campus | Rule | 2 | Pass on 26 December 2026 with `npm run check`. Tried for the airport and for Chennai, almost 300 km away. 50,000 random pairs that fit one search were always the same journey |
| TEST-39 | The student is in a group, and tries one 4.2 km away, and one at the same place 16 hours 10 minutes later | Both are allowed, because they are different journeys | Rule | 2 | Pass on 26 December 2026 with `npm run check` |
| TEST-40 | One student joins two open groups for the same journey at the same moment | Exactly one confirmation | Rule | 2 | Pass on 26 December 2026 with `npm run check`. Ten rounds. Creating and joining at the same moment also gave one group |
| TEST-41 | A student has three requests waiting from one search and is approved in one | The other two are withdrawn, and their organisers see them as no longer active. The student gets one notification | Rule, browser | 3 | Pass on 26 December 2026 with `npm run check`. The two other organisers saw "Cancelled". The notification named them |
| TEST-42 | The same student also has requests waiting for the return trip, for a place 10 km away, and for the same place 24 hours later | Those keep waiting | Rule | 3 | Pass on 26 December 2026 with `npm run check` |
| TEST-43 | Two organisers approve the same student at the same moment | Exactly one confirmation. The other organiser is told that the request is no longer active | Rule | 3 | Pass on 26 December 2026 with `npm run check`. 20 rounds |
| TEST-44 | A student joins an open group while an organiser approves them elsewhere | Exactly one confirmation | Rule | 3 | Pass on 26 December 2026 with `npm run check`. 20 rounds, also with creating a group instead of joining one |
| TEST-45 | A student sends a new request while they are being confirmed elsewhere for that journey | No request for that journey is left waiting | Rule | 3 | Pass on 26 December 2026 with `npm run check`. 20 rounds |
| TEST-46 | A student with requests waiting creates a group for that journey | They are told how many will be withdrawn. After they agree, they are in their group, and the requests are withdrawn | Rule, browser | 3 | Pass on 26 December 2026 with `npm run check`. The form named the number, and asked once more. Neither pressing Enter twice nor a second tap in the moment when the question appeared counted as an answer |
| TEST-47 | A member asks an approval-based group for the same journey | Refused, and told to leave first | Rule | 3, 4 | Phase 3: pass on 26 December 2026 with `npm run check`. They were refused, and led to their own group. That they have to leave it first will be said once leaving exists. Phase 4: pass on 27 December 2026 with `npm run check`. They were told to leave their group first |
| TEST-48 | The database is asked directly to save two confirmed memberships for one journey, on either side of midnight | The database refuses the second one | Rule | 2 | Pass on 26 December 2026 with `npm run check`. It also refused more members than seats, and fewer seats than members. The code and the database agreed on 6,000 random pairs, most of them right at the limit |

### Swapping groups

Covers [REQ-9](PRODUCT_REQUIREMENTS.md#req-9-swapping-groups).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-49 | A member, an organiser with members, and an organiser who is alone each join another open group and agree to swap | All three move in one step. The old group loses a member, passes to the next in line, or is cancelled. Everyone concerned is told | Rule, browser | 4 | Pass on 27 December 2026 with `npm run check`. In the browser, the student came from the results, read what happens to the old seat, and was in the new group with one press |
| TEST-50 | The new group fills up at the moment of the swap | The student stays in their old group, and is told why | Rule | 4 | Pass on 27 December 2026 with `npm run check`. 20 rounds, in which both came first now and then. If the switch was too late, the student read that the ride had just filled up, and that they still have their current one |
| TEST-51 | Two students swap into each other's full groups at the same moment | Both are refused and stay where they are. Nothing hangs | Rule | 4 | Pass on 27 December 2026 with `npm run check`. 20 rounds. With free seats in both, they changed places. If nobody else was in either of the two, one joined the other |
| TEST-52 | A student is in two groups to the same place, 24 hours apart, and joins one that leaves in between and matches both | The question names both groups. After agreeing, they leave both and are in the new one only | Rule, browser | 4 | Pass on 27 December 2026 with `npm run check`. Agreeing to only one of the two was not enough. In the browser, the question named both |
| TEST-53 | A clash appears between the question and the answer | The swap does not go ahead, and the student is asked again | Rule | 4 | Pass on 27 December 2026 with `npm run check`. Also when the old ride was booked or cancelled by then, or when the student had become its organiser. In the browser, after a cancellation, the question was only about joining |

### Leaving and handover

Covers [REQ-10](PRODUCT_REQUIREMENTS.md#req-10-leaving-and-handover).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-54 | A member leaves a group of four, before and after booking has started | They are warned in the second case. The seat is free, the others are told, withdrawn requests stay withdrawn, and the student can join another group for that journey | Rule, browser | 4 | Pass on 27 December 2026 with `npm run check`. When the booking started while the question was open, the student was asked again, with the warning. At three widths, tapping the same spot three times, 0.15 to 1.3 seconds apart, left the group once, and never joined it again. At nine widths, the way back in was not where "Leave" had been |
| TEST-55 | The organiser leaves a group of three. In another group of three, the organiser and the next in line leave at the same moment. In a group of two, both leave at the same moment | The first group passes to the next in line. The second passes to the last member. The third is cancelled. Whoever is left is told | Rule | 4 | Pass on 27 December 2026 with `npm run check`. 20 rounds each. If someone joined at the moment when an organiser who was alone left, they either took over the group, or read that it was cancelled. Both happened |
| TEST-56 | The organiser of a booked group leaves | The new organiser is told, the booking goes back to "Booking in progress", and the group stays closed | Rule | 4 | Pass on 27 December 2026 with `npm run check`. The new organiser reads that the booking has to be checked, and the other members that it has to be confirmed again |

### Changing, removing, and cancelling

Covers [REQ-11](PRODUCT_REQUIREMENTS.md#req-11-changing-removing-and-cancelling).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-57 | The organiser changes the time and the place while alone, while a request is waiting, after it is withdrawn, and after someone joined | Allowed, refused, allowed, refused | Rule, browser | 4 | Pass on 27 December 2026 with `npm run check`. In the browser, the time, the place, the seats, and the fare were changed. A form that was half filled in was still so after a look at My trips |
| TEST-58 | An organiser who is alone changes their group so that it is for the same journey as another group they are in, then as a request they have waiting | Both are refused, naming the group or the request | Rule | 4 | Pass on 27 December 2026 with `npm run check`. The message leads to the other ride |
| TEST-59 | An organiser who is alone changes the time after the closing time, with an expired request | Refused. The expired request can never be approved | Rule | 4 | Pass on 27 December 2026 with `npm run check`. The seats and the fare could still change |
| TEST-60 | A student whose group has departed changes another group of theirs to the same place and day | Allowed, because the departed group no longer counts | Rule | 4 | Pass on 27 December 2026 with `npm run check` |
| TEST-61 | An organiser who is alone moves the group to 10 minutes from now, into the past, and to a place inside the campus area | All are refused | Rule | 4 | Pass on 27 December 2026 with `npm run check` |
| TEST-62 | The organiser sets the seats below the number of members, and above the largest group size | Both are refused | Rule | 4 | Pass on 27 December 2026 with `npm run check`. When someone joined at the moment when the seats went down, there were never more people than seats, in 20 rounds |
| TEST-63 | The organiser removes a member, who then tries to come back | The seat is free, and the member is told. Coming back is refused | Rule | 4 | Pass on 27 December 2026 with `npm run check`. At nine widths from 320 to 1280 pixels, nothing moved while the organiser chose someone, and four taps on the same spot removed one person, and answered nobody who was waiting for a reply |
| TEST-91 | The organiser tries to remove themselves | The page does not offer it, and the API refuses | Rule | 4 | Pass on 27 December 2026 with `npm run check`. The page does not list the organiser |
| TEST-64 | The organiser cancels | The group leaves the results, everyone is told, and members can join another group for that journey | Rule, browser | 4 | Pass on 27 December 2026 with `npm run check`. If someone joins while the organiser reads the question, they are asked again, with the names, also when just as many people are in the group as before |
| TEST-65 | A member leaves while the organiser cancels | The group is cancelled, and the seat count is never negative | Rule | 4 | Pass on 27 December 2026 with `npm run check`. 20 rounds |
| TEST-103 | While someone reads the question before leaving, they become the organiser, or the last one in the group. While an organiser reads the question before cancelling, one member leaves, and another joins | Nothing happens yet. They are asked again, with what it means now | Rule, browser | 4 | Pass on 27 December 2026 with `npm run check`. In the browser, for cancelling, and for a booking that started while the question was open. A second tap at that moment did not count as an answer |

### Closing and finishing

Covers [REQ-12](PRODUCT_REQUIREMENTS.md#req-12-closing-and-finishing).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-66 | A group reaches its closing time, not full and not booking, with a request waiting | Nobody new can join, the request shows as expired and can no longer be approved, rejected, or withdrawn, and members see each other's numbers | Rule | 2, 3 | Phase 2: pass on 26 December 2026 with `npm run check`. Nobody could join from the closing time on, and members saw each other's numbers. Phase 3: pass on 26 December 2026 with `npm run check`. The request showed as expired to both sides, and nobody could answer or withdraw it |
| TEST-67 | A student whose group has departed joins a later one to the same place | Confirmed, without doing anything first. In the departed group they still count as a member, with the same contact details and fare | Rule | 2 | Pass on 26 December 2026 with `npm run check` |
| TEST-68 | After departure, the organiser and a member try to change, cancel, book, remove someone, and leave | All are refused | Rule | 4 | Pass on 27 December 2026 with `npm run check` |

### Booking

Covers [REQ-13](PRODUCT_REQUIREMENTS.md#req-13-booking).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-69 | A group becomes full | It shows as full. The booking stays "Not booked yet" | Rule | 4 | Pass on 27 December 2026 with `npm run check` |
| TEST-70 | The organiser starts the booking, a student tries to join, a member tries to change the status, and the organiser switches it back before and after the closing time | New joins are refused, waiting students are told, and members see each other's numbers. The member is refused. The group reopens only before its closing time | Rule | 4 | Pass on 27 December 2026 with `npm run check`. 40 rounds in which someone joined, asked, was accepted, or took a request back at the moment when the booking started. Whoever still waited was told once |
| TEST-111 | A group is full, or leaves within the hour, and nothing is booked yet | The organiser reads that they should book in any app, and the other members read who manages the booking | Browser | 6 | Pass on 27 December 2026 with `npm run check` |

### WhatsApp chat

Covers [REQ-14](PRODUCT_REQUIREMENTS.md#req-14-phone-numbers-and-whatsapp-chat).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-71 | Open a member's chat button in a settled group, and look at the page before it is settled | WhatsApp's page opens with the right number. Before that, the page says when the numbers will appear | Browser | 2 | Pass on 26 December 2026 with `npm run check`. The button opened `https://wa.me/910000000011` for the number 0000000011. WhatsApp itself was replaced by an empty page |

### Sharing on WhatsApp

Covers [REQ-15](PRODUCT_REQUIREMENTS.md#req-15-sharing-on-whatsapp).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-72 | Press the share button | WhatsApp's page opens with the trip, the seats left, and the link | Browser | 2 | Pass on 26 December 2026 with `npm run check`. WhatsApp itself was replaced by an empty page |
| TEST-73 | Open a shared link while signed out | Sign-in first, then the group. Nothing about the group is shown before that | Browser | 2 | Pass on 26 December 2026 with `npm run check`. The sign-in page held nothing about the group |
| TEST-95 | Open a shared link to a group that is full, cancelled, or finished | The page says so and offers a search for the same trip | Browser | 2, 4 | Phase 2: pass on 26 December 2026 with `npm run check`. Tried with a full and with a finished group. Phase 4: pass on 27 December 2026 with `npm run check`, with a cancelled group that had a fare |

### Fare estimate

Covers [REQ-16](PRODUCT_REQUIREMENTS.md#req-16-fare-estimate).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-74 | ₹1,200 with four members. ₹1,000 with three. No fare. Someone who could still join looks at a group with two members and a fare of ₹1,400 | A share of about ₹300. About ₹334. Nothing is shown. About ₹467, as if they were in it | Rule, browser | 2 | Pass on 26 December 2026 with `npm run check`. The one who could still join saw "Your share: about ₹467" |

### Notifications and My trips

Covers [REQ-17](PRODUCT_REQUIREMENTS.md#req-17-notifications) and [REQ-18](PRODUCT_REQUIREMENTS.md#req-18-my-trips).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-75 | Each event in the table of REQ-17 | Exactly the listed people get one each | Rule | 3, 4, 5 | Phase 3: pass on 26 December 2026 with `npm run check`, for asking, creating, joining, approving, and rejecting. Phase 4: pass on 27 December 2026 with `npm run check`, for all events of phase 4. Later phases: not run |
| TEST-76 | An action that fails | No notification is saved | Rule | 3 | Pass on 26 December 2026 with `npm run check`. This also held when saving the notification itself failed |
| TEST-77 | A student with two upcoming groups, one request waiting, and one past group signs in again | Upcoming groups and the request come first, soonest first, then the past one. The request shows when it ends. Unread notifications are still there | Browser | 2, 3 | Phase 2: pass on 26 December 2026 with `npm run check`. Two upcoming groups and a past one, in a new session. Phase 3: pass on 26 December 2026 with `npm run check`. The request showed when it ends, and what was unread was still unread after signing in again |
| TEST-102 | Look at My trips as someone whose group was cancelled, who was removed from one, who left one, and who cancelled their own | The cancelled one and the one with the removal stay until departure, marked "Cancelled" and "Removed". The one they left is gone. A request that had run out in a cancelled group is gone, too | Rule, browser | 4 | Pass on 27 December 2026 with `npm run check` |

### Reports and administration

Covers [REQ-19](PRODUCT_REQUIREMENTS.md#req-19-reports-and-administration).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-78 | An outsider reports a group, a member reports a member, and an outsider tries to report a member | The first two are accepted. The third is refused | Rule | 5 | Not run |
| TEST-92 | Send a report without a reason, about oneself, and twice about the same group | All are refused, apart from the first report about the group | Rule | 5 | Not run |
| TEST-93 | The administrator tries to suspend their own account | Refused | Rule | 5 | Not run |
| TEST-79 | The administrator dismisses one report and disables the group in another | The first report is closed, and nothing else changes. In the second, members are told, and the group leaves the results | Browser | 5 | Not run |
| TEST-80 | Suspend a signed-in student who has a group, a seat, and a request waiting | Their next action is refused, their seats are free, their group has a new organiser, and the request is withdrawn | Rule | 5 | Not run |
| TEST-81 | Lift that suspension | They can sign in again. Their old seats do not come back | Rule | 5 | Not run |

### Errors and usability

Covers [REQ-21](PRODUCT_REQUIREMENTS.md#req-21-errors-and-usability).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-82 | Seats 1, 7, or 2.5, a fare of 0, below 0, or above its limit, text in number fields, and text above its limit, sent straight to the API | Refused with a message. Nothing is saved | Rule | 2 | Pass on 26 December 2026 with `npm run check`. Nothing was saved |
| TEST-83 | Open every page on a phone-sized screen, while it is loading, and with nothing to show | Everything can be read and used, and each state says what is going on | Browser | 1, 2, 3, 4, 5 | Phase 1: pass on 26 December 2026 with `npm run check`. Every page at 1280 by 720 and at the size of a Pixel 7, also with a slow database, without a phone number, when a page fails, and without the database. Phase 2: pass on the same day with the same command, for the trip form, the results, a group, a new group, and My trips. No two texts, icons, or fields lay on top of each other at any of five widths from 320 to 1280 pixels, also with a name of 100 characters. An open page updated itself without flickering or jumping, also on a slow connection, and stayed as it was without one. Phase 3: pass on 26 December 2026 with `npm run check`, for asking and answering, a new group with approval, and the notifications, also with none. Phase 4: pass on 27 December 2026 with `npm run check`, for the six new pages and the new states of a group, at four or five widths each, also with the longest names. Later phases: not run |
| TEST-100 | The connection breaks, is slow, or comes back while someone joins, asks, or answers | They read what happened until they press the next button. If the page already shows that it worked, nothing claims that it did not | Browser | 3 | Pass on 26 December 2026 with `npm run check`. The message was there at once, also when the page had updated itself in the meantime, and was still there three updates later |
| TEST-101 | Fill in half of a form, look at something else, and come back. Then someone else signs in in the same browser | What was entered is still there, and nobody else sees it | Browser | 3 | Pass on 26 December 2026 with `npm run check`. The search and the form for a new group, after a look at the notifications and after changing the trip. Signing out in one tab also emptied the others |
| TEST-84 | Two students on two phones: create, find, join, chat, book | It works from start to finish on the deployed site | Phone | 6 | In part on 28 December 2026, reported by the project owner: on an Android phone, they signed up with two accounts one after the other, joined and left a ride, and created and edited one. After moving the pin, the ride kept its old name, and the second account did not find it ([ISSUE-34](KNOWN_ISSUES.md#resolved)). Not tried yet: two phones at the same time, the chat, and booking |

### Launch check

Covers the whole site as it is after phase 4.

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-104 | Someone who uses a screen reader joins a ride. While its page is open, the organiser cancels it on another device | The screen reader says both: that they are in, and that the ride was cancelled | Browser, by hand | 6 | First fail, then pass, both on 27 December 2026 with Orca 42 and Firefox 148. At first, only the sentence below "You're in!" was read out, and nothing after the cancellation. The page now has one hidden line that is always there, and that says when the ride reaches another state, for example that it is full, booked, or cancelled (`Announcement`). After that, both were read out, and only once. A first version of this repair silenced the notice that the details have changed (DEC-17), which had been read out before. Now that notice, the last seat, a request that was taken back, and the notes for an organiser are read out as well. Browser tests watch these elements, and fail without the change |
| TEST-105 | Go through the main journey with the keyboard alone, and with a screen reader: sign up with a mistake, search, choose a place, join, create a ride with a mistake, accept, decline, switch, and leave | Everything can be reached and pressed, and every field, mistake, and result is read out | By hand | 6 | Pass on 27 December 2026 with Orca 42 and Firefox 148, apart from what [ISSUE-30](KNOWN_ISSUES.md#issue-30-what-a-screen-reader-does-not-say) lists. The map can be used as well: its pin moves with the arrow keys |
| TEST-106 | Run the browser tests in Firefox, and in WebKit, the engine of Safari, at the size of a computer and of an iPhone | The site behaves as in Chromium | Browser | 6 | Pass on 27 December 2026 with `npx playwright test --project=firefox`, `--project=safari`, and `--project=iphone`, in Firefox 162 and WebKit 27.2: 244 tests in each. Two are left out there, because only Chromium can imitate a finger that moves. With `--project=safari`, three of the 244 had failed before. After a correction, they passed together with the rest of their files. One had typed into a field at the very moment when the page brought back what had been entered before. The other two had run into their own time limit, which was made for Chromium. In the first runs, other tests had failed. The causes were in the tests as well: they needed a mouse, or went on before the page had started |
| TEST-107 | On the live site, four new students go through the whole journey at the same time, on five devices: sign up with a mistake, search with the real place search, create a ride, share it, take the last seat together, change, remove, leave, ask, accept on a second device, switch, book, hand over, cancel, and sign out and in | Everything works as on the local copy. Nothing goes wrong in the browsers or on the server | By hand | 6 | Pass on 27 December 2026 with a script and the version of phase 4, in Chromium on a computer and at the size of a Pixel 7, in Firefox, and in WebKit at the size of an iPhone 15 and an iPhone SE. Of the two who pressed "Join" together, one got the last seat, and the other read that the ride had just filled up. Vercel's log had 2,124 requests and no error of the server. Joining took 2.4 seconds, switching 0.8, and a page that was open showed a change of someone else after 1 to 8 seconds. All rides of the test were cancelled afterwards. Pass again on the same day with the version of phase 6 and the same script, which also looked at what was new: "electronic city" is answered with "That’s right by campus", a full ride says who books, and the line for screen readers says "This ride was cancelled." Vercel's log had 1,451 requests and no error of the server, and the rides of this test were cancelled as well |
| TEST-108 | Follow the README in an empty folder, as someone who has never seen the project | Every step works, and at the end, the search shows three rides to the airport | By hand | 6 | Pass on 27 December 2026, in a new folder with only the files of the repository, on Linux with Node.js 22.14 and Docker Compose 5.1. The database got another name and port, because the one of the project was running. With the README of phase 4, two things had gone wrong before: a password with `#` was cut off without a warning, and an empty key for the place search stopped the third step. Both are described now. The hints for a port that is taken and for a changed database password were tried as well |
| TEST-109 | Search for a place that is right by campus, such as "electronic city" | It is not suggested, and the list says that it is too close | Rule, browser | 6 | Pass on 27 December 2026 with `npm run check`. Before that, the list said that nothing was found |
| TEST-110 | Check every page and state with an accessibility tool, at the width of a small phone, a phone, and a computer | It finds nothing that keeps someone from using a page | By hand | 6 | Pass on 27 December 2026 with axe 4.14, on 40 pages and states at 320, 412, and 1280 pixels: 4,542 rules passed, and none failed. On a page with mistakes that were made on purpose, it found nine kinds of them |

### Travel periods

Covers [REQ-22](PRODUCT_REQUIREMENTS.md#req-22-travel-periods).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-85 | Create a group inside a period, and one outside. Then enter a period around the second one, and move the first one to a date outside every period | Both can be created and found. Each group belongs to the period in which it departs, or to none, also after these changes | Rule | 7 | Not run |
| TEST-86 | Add an overlapping period | Refused, naming the period it clashes with | Rule | 7 | Not run |
| TEST-94 | Add a period that ends before it starts | Refused | Rule | 7 | Not run |
| TEST-114 | A vacation is ahead, and no other period is running or starts before it. Look at which groups are shown first | The groups of the vacation | Rule | 7 | Not run |

### Demo start state

Covers [REQ-23](PRODUCT_REQUIREMENTS.md#req-23-demo-start-state).

| ID | Scenario | Expected result | Type | Phase | Result |
|---|---|---|---|---|---|
| TEST-87 | Reset the demo data, sign in as a student who is still looking, and search for the airport tomorrow night | There are groups to join. The other dummy students are already in theirs, and My trips shows them | Browser | 2, 3, 4 | Phase 2: pass on 26 December 2026 with `npm run check`. Three groups for tomorrow night, one of them under "Other times". Phase 3: pass on 26 December 2026 with `npm run check`. Rohan found three approval-based cabs to the station. Phase 4: pass on 27 December 2026 with `npm run check`. The full group is booked now, and nobody can join it |
| TEST-88 | Check the start state against the rules after a reset, also when the reset runs just before midnight | No student is in two groups for the same journey, no group has too many members, and every upcoming group is still upcoming | Rule | 2, 3, 4 | Phase 2: pass on 26 December 2026 with `npm run check`. Tried with resets at midnight, 6:45 am, 1:20 pm, 10:59 pm, and 11:59 pm. Phase 3: pass on 26 December 2026 with `npm run check`. For three weeks after a reset, there was a late cab to the airport every night. Phase 4: pass on 27 December 2026 with `npm run check` |
