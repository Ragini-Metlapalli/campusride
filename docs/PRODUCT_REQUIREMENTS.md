# Product Requirements

This document defines what CampusRide should do and for whom: the product problem, users, features, user journeys, business rules, acceptance criteria, the scope of the MVP (minimum viable product), which is the first version, and what could come after it. The reasons for important choices are in [DECISIONS.md](DECISIONS.md).

Everything here is approved by the project owner unless it is marked **Proposed**. A proposed part is not built until the decision it links to is approved. Not everything is built yet: reports and the rights of an administrator (REQ-19), suspending a student (REQ-1), the copy for real students (REQ-1 and REQ-2), travel periods (REQ-22), and the other features of the [future scope](#future-scope) are still missing. The [implementation plan](IMPLEMENTATION_PLAN.md) shows the progress.

## Problem

Every vacation, students of IIIT Bangalore travel to the airport, railway stations, and bus terminals. Nobody wants to pay for a whole cab, or to travel alone late at night, and other students are going to the same place at about the same time. The hard part is finding them.

- **Who has it:** students travelling between campus and places such as the airport, stations, bus terminals, and exam centres, most of all around holidays and exams.
- **What they do today:** they ask in WhatsApp groups. One student asks whether anyone is going to the airport, another replies, a third posts a separate message, a fourth asks to change the time, and someone starts yet another group. Places, times, seats, cancellations, and each person's share are all worked out by hand, in messages.
- **Why that falls short:** messages get buried, cannot be searched by place or time, and do not show whether a seat is still free or whether someone has really joined.

## Solution

CampusRide lets a student say where and when they are going, shows the groups that fit, and lets them join one or start their own. It always shows how many seats are left, and it makes sure that nobody holds two seats for the same journey. It works alongside WhatsApp: students find each other here, and talk there.

CampusRide is planned as two versions. The **demo site** is filled with made-up data, so that anyone can try the app. Its ready-made accounts are called **dummy accounts**. Real students get a **separate copy** of the site ([DEC-16](DECISIONS.md#dec-16-a-separate-copy-for-real-students)).

## Users and permissions

- **Student:** anyone signed in.
- **Member:** a student who is confirmed in a group.
- **Organiser:** the member who created the group, or took it over.
- **Administrator:** a normal account with extra rights to handle reports and misuse (REQ-19), and to enter travel periods (REQ-22). Neither is built yet.

These are the words of the documents and the code. The site itself uses simpler ones, such as "ride" for a group ([DEC-26](DECISIONS.md#dec-26-the-words-on-the-site)).

| Action | Signed out | Any student | Member | Organiser | Administrator |
|---|---|---|---|---|---|
| Search groups. See route, time, seats, fare, booking status, and organiser's name | No | Yes | Yes | Yes | Yes |
| Join a group or ask to join | No | Yes | Already in | Already in | As a student |
| See members' names | No | No | Yes | Yes | Yes |
| See members' phone numbers | No | No | Once settled (REQ-14) | Once settled (REQ-14) | No |
| Leave | No | No | Yes | Yes, with handover | As a member |
| See the name and email address of someone who asks to join | No | No | No | Yes | No |
| Approve, reject, remove, change, cancel, book | No | No | No | Yes | No |
| Report a group | No | Yes | Yes | Yes | Yes |
| Report a member of the group | No | No | Yes | Yes | Yes |
| Review reports, disable a group, suspend a student, lift a suspension | No | No | No | No | Yes |
| Enter travel periods | No | No | No | No | Yes |

## Limits

These values are starting points. The rest of this document refers to them by name, and the application keeps them in one settings file.

| Limit | Value |
|---|---|
| Search distance | 2 km from the place the student entered |
| Search time | 8 hours before or after the time the student entered |
| Same-journey distance and time | Always twice the search values, so 4 km and 16 hours |
| Close match | Within 3 hours of the student's time |
| Distance weight | When results are ordered, 1 km counts as much as 15 minutes |
| Campus | IIIT Bangalore, at 12.8443 N, 77.6633 E on OpenStreetMap |
| Campus area | 2 km around the campus |
| Group size | 2 to 6 people, including the organiser but not the driver |
| New groups | 10 within 24 hours for each student |
| Closing time | 1 hour before departure |
| Furthest departure | 6 months ahead |
| Furthest place | 500 km from the campus |
| Fare | ₹1 to ₹50,000, in whole rupees |
| Text | 100 characters for the name of a place, 500 for a note |
| Contact time | Until 24 hours after departure. Then phone numbers are hidden again |
| Signed-in time | 7 days since the last visit |
| Sign-in attempts | 20 a minute from one network address, successful ones included. The same for signing up |
| Sign-up | A name of up to 50 characters, an email address of up to 254, and a password of 8 to 128 |
| Place search | Starts at 3 letters. Moving a pin counts as a search. 30 searches a minute and 200 a day for each student. 100 a minute and 700 a day from one network address, however many students share it |

## MVP scope

**In the MVP:** signing in with dummy accounts, signing up on the demo site, entering a trip with place search and a map, finding matching groups, creating and joining groups, which are either open (students join at once) or approval-based (the organiser decides), one group per journey, leaving and swapping groups, changing plans, booking status, phone numbers and WhatsApp chat between members, sharing a group on WhatsApp, an optional fare estimate, notifications, and the My trips page. Before real students are invited, two more things are needed: reports that an administrator handles (REQ-19), and a separate copy of the site for these students (REQ-1).

**Left out on purpose, and not planned for later either:**

| Left out | Why |
|---|---|
| Live vehicle tracking | Not needed to find people to travel with |
| Guaranteed fares | Only the cab app knows the real price, and it changes all the time |
| Automatic dispute handling | Reports and an administrator will be enough for one college |
| Invite-only groups | The two joining types, open and approval-based, cover the need |

## Future scope

None of these features is built yet ([DEC-28](DECISIONS.md#dec-28-what-could-come-after-the-first-version)). Three of them come first:

- **Sign-in with the college email**, so that only students of the college have access. So far, a sign-in with Google and an access code is planned for real students (REQ-1). The college email could replace both, if the college allows it ([ISSUE-35](KNOWN_ISSUES.md#issue-35-whether-the-college-allows-a-sign-in-with-its-email)).
- **Travel periods**, such as vacations and exam weeks. An administrator enters their dates, and the app assigns the groups to them. Before a vacation, the groups for this vacation are then shown first (REQ-22).
- **Reports** about a group or a member. An administrator reviews them and takes action (REQ-19). They have to be ready before real students use the app.

The first version works without them. The demo site is open to everyone, so it does not ask for a college account ([DEC-12](DECISIONS.md#dec-12-dummy-accounts-for-now)). Travel periods can wait, because students can already search by date and time. Reports can wait as well, because no real students use the app yet ([DEC-14](DECISIONS.md#dec-14-what-an-administrator-can-do)).

After these three, the app can be extended further:

| Feature | Why it is not in the first version |
|---|---|
| Chat in the app | WhatsApp already does this well |
| Notifications outside the app, for example by email | The app shows notifications itself (REQ-17), and the demo site never sends mail (REQ-1) |
| Booking the vehicle in the app, and paying one's share there | Cab apps already handle booking and payment |
| Live fares | Cab apps already show them. In CampusRide, the organiser can enter an estimate (REQ-16) |
| Women-only groups | It is not known yet whether students want them |
| Ratings | Reports come first, because an administrator can act on them |
| Calendar integration | Not needed to find or join a group |
| Suggesting places that other students have used | A list of common places covers the usual trips ([DEC-22](DECISIONS.md#dec-22-a-built-in-list-of-common-places)) |

## User journeys

1. **Find and join.** A student signs in, picks a direction, a place, and a time, compares the groups that fit, and joins an open one or asks to join an approval-based one.
2. **Create.** If nothing fits, the student creates a group from what they already entered.
3. **Approve.** The organiser of an approval-based group approves or rejects each request. A student who is approved in one group stops waiting for the others.
4. **Change plans.** A member leaves, or the organiser hands over, changes, or cancels the group. Everyone affected is told.
5. **Travel.** The group fills up, starts booking, or reaches its closing time. Members see each other's phone numbers, talk on WhatsApp, and book a cab outside CampusRide.

## Requirements

Each statement is an acceptance criterion that can be checked by using the product, once it is built.

### REQ-1: Signing in

- Everyone signs in with an email address and a password. There are ready-made dummy accounts: students and one administrator.
- Users can also sign up with a name, an email address, and a password, and are signed in at once ([DEC-21](DECISIONS.md#dec-21-users-can-sign-up-on-the-demo-site)). The new account is always an ordinary student's, and nothing else about it can be chosen.
- An email address can have only one account. Whether the address belongs to the person is not checked, and no mail is ever sent. The sign-up page says so, and also says that accounts are cleared now and then.
- The passwords of the dummy accounts are not shown on the site. The project owner gives them to the people who need them.
- Someone who comes back within the signed-in time is still signed in, unless they signed out. Signing out counts for every open tab of the browser.
- Signed-out users see only the landing page, the sign-in page, and the sign-up page. Any other page sends them to sign in, and then on to the page they wanted. The API refuses their requests.
- A wrong email address or password is refused with one message that does not say which of them was wrong. Attempts beyond the limit are blocked, and the message says when to try again. The same limit applies to signing up.
- A suspended student is refused at their next action, even if they are already signed in.
- Real students get a separate copy of the site, without dummy accounts and without this sign-up ([DEC-16](DECISIONS.md#dec-16-a-separate-copy-for-real-students)). There, a student signs in with Google, and enters an access code the first time. A wrong code is refused, and the limit for sign-in attempts applies to it too.

### REQ-2: Profile

- A profile page shows the student's name, email address, and phone number.
- Dummy accounts have made-up names. Phone numbers on the demo site have 10 digits and start with 0, so they cannot exist, and nobody trying the app can message a stranger. Someone who signs up gets such a number automatically. Profiles on the demo site cannot be changed.
- On the copy for real students, a student without a number is asked for one the first time they join a group, ask to join one, or create one, and is told who will see it and when. It must have 10 digits and start with 6, 7, 8, or 9. They can change it later.

### REQ-3: Entering a trip

- The student picks "from campus" or "to campus", and enters the place at the other end, a date, and a time.
- Typing shows suggestions. The most common places, such as the airport and the stations, appear at once ([DEC-22](DECISIONS.md#dec-22-a-built-in-list-of-common-places)). Choosing a suggestion puts a pin on a map. The pin can be dragged, and its final position is what counts.
- The name of the place follows the pin ([DEC-27](DECISIONS.md#dec-27-the-name-of-a-place-follows-its-pin)). Up to half the search distance from the chosen place, its name stays, and what is next to the pin stands in front of it, such as "Terminal 2, Kempegowda International Airport". Further away, the place is called like the road and the area there. The form also says how far the pin was moved. Until the name of the new spot is there, or if nobody knows one, the place is called by its distance, such as "5 km from Kempegowda International Airport". Whoever sets the pin by hand and types a name for the place keeps that name, unless it is the name of a common place. The student only has to type a name if nobody knows the spot and there is nothing to measure the distance from, for example for a pin that was set by hand without a name.
- The campus end of a trip is the campus. Someone who starts a group can move the spot where it meets within the campus area, for example to a gate or a hostel. A search always counts from the centre of the campus ([DEC-24](DECISIONS.md#dec-24-only-an-organiser-chooses-the-exact-spot-on-campus)). An info button explains this. The place at the other end must be outside the campus area.
- If place search is unavailable, the student can place the pin by hand and name the place. If it only finds places in the campus area, the page says that they are too close.
- The place has to be chosen from the suggestions or set with the pin. Typed text alone is not enough. The place cannot be further away than the limit for the furthest place.
- The date and time have to exist, be in the future, and not be beyond the furthest departure. This also applies to a search.
- The form asks for a meeting point, not a home address.
- All dates and times are Indian time, whatever time zone the server uses.
- Searching stores nothing about the student's plans.

### REQ-4: Finding groups

- The results contain every group that is accepting people (REQ-6), goes in the same direction, and is within the search distance and the search time.
- The date does not matter. A search for 11:45 pm also finds a group leaving at 12:30 am, and the result clearly says that it leaves the next day.
- Results are ordered by a score, lowest first. The score is the number of minutes between the two times, plus the distance between the two places and the distance between the two campus ends, both turned into minutes with the distance weight. If two groups have the same score, the one with more members comes first, and then the older one.
- Close matches come first. The rest appear under "Other times".
- Each result gives its reasons, such as "leaves 20 minutes after your time", "300 m from campus", and "2 seats left".
- Groups that rejected or removed the student are not shown. Groups that they have asked already are marked.
- If the student is already in a group for the same journey (REQ-8), the page says so and links to it.
- If nothing fits, the page says so and offers to create a group, as long as there is still time for others to join it (REQ-5).
- Results stay when the time of the search comes, because a later group can still fit.

### REQ-5: Creating a group

- The student sees matching groups first, and can still create their own.
- They choose the joining type (open or approval-based), the number of seats, and optionally a fare. Open is selected by default. The joining type cannot be changed later.
- Departure must be late enough that the closing time is still in the future. Otherwise the group would close at once.
- If the student changes the trip while they fill in the form, their other choices stay. Only the fare is asked again when the cab goes somewhere else.
- The number of seats has to be a whole number within the group size.
- The organiser is a confirmed member from the start, and takes one seat.
- A student cannot start more groups within 24 hours than the limit for new groups.
- If the student has requests waiting for the same journey, the form tells them, before they confirm, how many will be withdrawn.

### REQ-6: Joining an open group

- A group is accepting people while it is active (not cancelled or disabled), has a free seat, has not started booking (REQ-13), and has not reached its closing time (REQ-12).
- Joining confirms the student immediately. When the last seat is taken, the group is full.
- When several students try to take the last seat, exactly one gets it. The others are told that the group has just filled up, and are shown other groups.
- A student who was removed from a group cannot join it again. A student who left can.
- If the group's details have changed since the student saw them, nothing happens yet. The app shows the new details and asks again.

### REQ-7: Asking an approval-based group

- A student asks to join, and is confirmed only when the organiser approves. Nobody can join such a group directly.
- Before asking, the student is told that the organiser will see their name and email address, and when the request will end at the latest.
- The organiser approves or rejects each request individually. Every request keeps its place in their list and shows what became of it, so that nobody is answered by mistake.
- A request waits until it is approved, rejected, or withdrawn, or until the group starts booking, is cancelled or disabled, or reaches its closing time. In the last case it shows as expired, and nobody is notified.
- A full group takes no new requests. Requests that are already waiting stay, and can be approved if a seat becomes free.
- Approving fails with a clear message if the group is full or the request is no longer waiting. Giving the same answer twice changes nothing and is not an error. If the student took the request back and asked again in the meantime, the answer counts for the new request.
- A student can have only one request waiting in a group.
- A student who was rejected or removed cannot ask the same group again. A student who withdrew or left, or whose request was closed by a booking, can.
- If the group's details have changed since the student saw them, nothing happens yet. The app shows the new details and asks again.

### REQ-8: One group per journey

- Two groups count as the same journey if they go in the same direction and are within the same-journey distance and time of each other. The date and the campus end are not compared.
- A student is never confirmed in two groups for the same journey, even when several actions happen at the same moment.
- While a student is in a group, they can join or create another one for the same journey only by swapping (REQ-9). They cannot ask to join an approval-based group for it, because a request does not secure a seat. The app says so, links to their group, and tells them to leave first.
- A student can have requests waiting in several groups for the same journey. A rejection in one leaves the others alone.
- When a student is confirmed, all their other waiting requests for the same journey are withdrawn. The student is told, and those organisers see the requests as no longer active.
- Groups that have departed do not count, so a student who missed the cab can join a later one.

### REQ-9: Swapping groups

- If a student who is in a group joins an open group or creates one for the same journey, the app asks once, for example "You'll leave your current ride with Priya and join this one."
- Leaving and joining happen together. If the new group can no longer take the student, they stay where they are, and are told why.
- If the new group clashes with two of their groups, because it is for the same journey as each of them, the question names both, and the swap leaves both. The swap goes ahead only if the clashing groups are exactly the ones the student agreed to leave.
- Leaving works as in REQ-10.

### REQ-10: Leaving and handover

- A member can leave until departure. Their seat is free at once, and the others are told. Requests that were withdrawn earlier do not come back.
- If booking has started, the app warns the student before they leave.
- When the organiser leaves, the member who joined first takes over. The confirmation says who that is, and the new organiser and the members are told.
- If the organiser is the only member, leaving cancels the group.
- If leaving means more by now than what the student has read, because booking has started, or because they have become the organiser or the last member, nothing happens yet. The app asks again ([DEC-25](DECISIONS.md#dec-25-every-step-that-others-notice-has-a-page-of-its-own)).
- If the ride was marked as booked, it goes back to "Booking in progress" when the organiser leaves, until the new organiser confirms it. The group stays closed.

### REQ-11: Changing, removing, and cancelling

- While nobody else is in the group or waiting, the organiser can change its date, time, and places, until its closing time. As soon as someone else joins or asks to join, these are locked.
- The new details have to follow the same rules as a new group (REQ-3 and REQ-5).
- A change is refused if the group would then be for the same journey (REQ-8) as another group the organiser is in, or as a request they have waiting. The message says which one.
- Seats and fare can change until departure. Seats stay within the group size, and cannot go below the number of members.
- The organiser can remove another member until departure. That member is told, and their seat is free at once. An organiser cannot remove themselves. They leave instead (REQ-10).
- The organiser can cancel the group until departure, after confirming. It leaves the results at once, everyone in it or waiting is told, and they are free to join another group.
- If someone has joined whose name the organiser has not read before cancelling, nothing happens yet. The app names everyone who would lose their seat, and asks again.

### REQ-12: Closing and finishing

- A group closes and finishes by itself when the time comes. Nobody has to press anything.
- At its closing time, a group stops accepting people, waiting requests expire, and members can see each other's numbers (REQ-14).
- At departure, the group is finished. Nobody can change it or leave it any more, and its members are free to join another group. It can still be viewed and reported.

### REQ-13: Booking

- The booking is "Not booked yet", "Booking in progress", or "Booked". Only the organiser changes this, in either direction, because a booking can fall through. As long as nobody else is in the group, the app does not offer to start it.
- Starting the booking closes the group: nobody new can join, waiting requests are closed and those students are told, and members can see each other's numbers. The page says all of this first. Going back to "Not booked yet" reopens the group, if its closing time has not passed.
- A full group stays "Not booked yet" until the organiser changes it. As long as it does, and somebody else is in it, the page tells the organiser to book in any app, and the other members who manages the booking. The same goes for a group that is about to leave.
- The group shows two labels: seats, such as "3 of 4 seats taken", which the app counts, and the booking, which the organiser sets.

### REQ-14: Phone numbers and WhatsApp chat

- A group is settled when it is full, has started booking, or has reached its closing time.
- Members see each other's phone numbers only while the group is settled, and only within the contact time. Before that, the page says when the numbers will appear.
- Next to each number, a button opens a WhatsApp chat with that person.

### REQ-15: Sharing on WhatsApp

- A button on the group page opens WhatsApp with the trip, the seats left, and a link already typed. The student chooses where to send it.
- The link opens the group. Someone who is signed out signs in first, and sees nothing about the group before that.
- If the group is full, closed, cancelled, or finished, the page says so and offers a search for the same trip.

### REQ-16: Fare estimate

- The fare is optional and typed by the organiser, within its limits.
- If there is one, the group shows each person's share, rounded up and labelled as an estimate. For members, it is the fare divided by the current members. Someone who could still join sees what their share would be with them in the group. It changes when members join or leave.
- If there is none, no fare is shown. The app never suggests one.

### REQ-17: Notifications

| Event | Who is told |
|---|---|
| Someone asks to join | Organiser |
| A student is confirmed, by joining, approval, or creating a group | That student, including which other requests were withdrawn. The other members |
| A request is rejected | The student |
| Someone left or was removed | The other members, and the person removed |
| Seats or fare changed | The other members |
| The group has a new organiser | The new organiser and the members |
| Booking status changed | The other members |
| Requests closed by a booking | Those students |
| The group was cancelled or disabled | Members and students who were waiting |

- Nobody is notified about their own action, except that a student always gets a notification when they are confirmed.
- If one event matches two rows of the table, a person gets one notification that says both.
- A bell shows the number of unread notifications. Each one links to its group, and they are still there after signing in again. Opening the list marks them as read.
- If a student asks, takes the request back, and asks again, the organiser keeps only the latest notification about it.
- A change and its notifications are saved together, so one never exists without the other.

### REQ-18: My trips

- It lists the student's upcoming groups and waiting requests, soonest first, followed by past ones.
- A waiting request shows when it ends, with a reminder that the student can ask other groups or join an open one in the meantime. One whose time has run out says so until the group has left, because nobody is notified about it (REQ-7).
- A trip that was cancelled, or from which the student was removed, stays in the list until its departure, marked "Cancelled" or "Removed", so that nobody wonders where it went. Someone who left by themselves does not see it any more.

### REQ-19: Reports and administration

Not in the MVP, but needed before real students use the site. See [DEC-14](DECISIONS.md#dec-14-what-an-administrator-can-do).

- Any student can report a group, with a reason and an optional note. Members can also report another member. Someone who has left can report the group and name the person in the note.
- Nobody can report themselves, or send a second report about the same group or person while their first one is open.
- The administrator sees open reports, with the group and everyone who was in it, and can dismiss a report, disable a group, suspend a student, or lift a suspension.
- An administrator cannot suspend their own account.
- Disabling a group works like cancelling it, and the message says that an administrator did it.
- Suspending a student signs them out, withdraws their waiting requests, and counts as leaving all their upcoming groups. Lifting the suspension lets them sign in again, but does not bring those groups back.

### REQ-20: Privacy

- Students outside a group, including former members, see its route, time, seats, fare, booking status, and organiser's name, but no members' names and no phone numbers. This also holds for old notifications.
- These rules apply to the data the server sends, not only to what the page shows.
- Every action is checked on the server against the permissions above.

### REQ-21: Errors and usability

- Every error says what happened and what to do next. For example: "This ride just filled up.", with "Other rides for this trip" below it.
- If an action fails, nothing is half saved, and the form keeps what the student typed. A form that is only half filled in is still so when the student comes back to it in the same tab. The form above the results always shows the trip that they are for.
- Forms do not offer what cannot be chosen, such as past dates. The server checks everything again, by its own clock, because time passes while a form is open and the clock of a device can be wrong.
- Pages that are loading or have nothing to show say so.
- Every page works in a phone's browser as well as on a computer.
- The results, the page of a group, My trips, and the notifications bring themselves up to date every ten seconds while someone is looking at them. Nothing flickers or jumps. Without a connection, the page stays as it is, says so, and catches up afterwards ([DEC-23](DECISIONS.md#dec-23-open-pages-update-themselves)).

### REQ-22: Travel periods

Not in the MVP. See [DEC-28](DECISIONS.md#dec-28-what-could-come-after-the-first-version).

- A travel period is a time when many students travel, such as a vacation or the exam weeks. An administrator creates and manages periods, each with a name, a start date, and an end date. Overlapping periods are refused, and so is an end before the start.
- A group that departs during a period belongs to it. The app assigns the group automatically, so nobody has to choose a period. Groups that depart at any other time work as usual.
- Before a period starts, its groups are shown first. Three details are still open ([ISSUE-36](KNOWN_ISSUES.md#issue-36-where-students-see-the-groups-of-a-travel-period)): where students see them, whether the order of the search results changes as well (REQ-4), and which groups come first while another period is running.

### REQ-23: Demo start state

- The demo site never starts empty. Dummy students have already created and joined groups, so there is something to find, join, and manage from the first minute.
- The groups cover the main situations: open and approval-based, almost full, settled, waiting for an answer, late at night, in both directions, and in the past.
- Dates are relative to the moment of the reset, so there are always upcoming trips. For the busiest trip, a late cab to the airport, there is one on every night of the next three weeks.
- The start state follows the same rules as everything else. For example, no student is in two groups for the same journey.
- One command puts everything back to this state. Accounts that users created by signing up are deleted.
