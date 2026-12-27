# Known Issues

This document tracks what is still unresolved: bugs, limitations, risks, and pending decisions. Resolved issues stay here with a note of how they were resolved.

## Pending decisions

### ISSUE-35: Whether the college allows a sign-in with its email

So far, real students are meant to sign in with Google and an access code ([DEC-16](DECISIONS.md#dec-16-a-separate-copy-for-real-students)). Sign-in with the college email comes first in the [future scope](PRODUCT_REQUIREMENTS.md#future-scope), but it may need the permission of the college ([DEC-12](DECISIONS.md#dec-12-dummy-accounts-for-now)). Two things are open: whether the college gives it, and whether the site for real students uses this sign-in from its first day, or starts with Google and the code. Until this is decided, DEC-16 applies, so [TASK-28](IMPLEMENTATION_PLAN.md#phase-5-ready-for-real-students) does not have to wait.

### ISSUE-36: Where students see the groups of a travel period

Before a travel period starts, its groups are to be shown first (REQ-22). But inside the app, students find new groups only through the search, and it only shows groups that leave around the time that they enter (REQ-4). Someone who looks for a ride tomorrow does not see the groups of a vacation next month. It is open where else the app shows them, and whether the order of the search results changes as well.

It is also open which groups come first while one period is running and the next one is ahead. If the running one came first, and the exam weeks lead straight into a vacation, the groups of the vacation would not come first before it starts.

## Risks

### ISSUE-6: Too few groups at the start

With few groups, most searches find nothing, and students go back to WhatsApp. The main answer is a button that shares a group on WhatsApp ([DEC-13](DECISIONS.md#dec-13-share-a-group-on-whatsapp)). Starting with one college and one busy travel date also helps.

### ISSUE-7: Place search may miss some places

Place search uses open map data, such as OpenStreetMap, which volunteers maintain, so some places may be missing. In a trial with 32 typical searches on 26 December 2026, the place search alone suggested the right place 31 times, and together with the list of common places every time ([DEC-22](DECISIONS.md#dec-22-a-built-in-list-of-common-places)). The exam centre brand "iON Digital Zone" was only found in other cities. For everything the search does not find, the student can place the pin on the map by hand.

### ISSUE-8: Approvals can be slow

Notifications appear only inside the app, so an organiser who does not open it does not see requests. Open groups avoid this, because nobody has to approve anything, and they are the default. The same goes for bad news: someone whose group was cancelled, who was removed, or who has to take over learns it only the next time they open the app.

## Limitations

### ISSUE-9: Phone numbers can still be collected

Someone could take the last seat of a group, read the numbers, and leave. An organiser could see them early by starting the booking, or by lowering the seats to the current number of members, and then undoing it. The members are told each time. From [phase 5](IMPLEMENTATION_PLAN.md#phase-5-ready-for-real-students) on, they can also report it.

### ISSUE-10: Phone numbers are not checked

This concerns the copy of the site for real students ([phase 5](IMPLEMENTATION_PLAN.md#phase-5-ready-for-real-students)), where students enter their own number. Checking it by SMS costs money, so the number can be wrong. On the demo site, all numbers are made up, and nobody can change them.

### ISSUE-11: Dummy accounts are shared

Everyone who has the passwords uses the same accounts, including the administrator account, and sees and changes the same made-up data. The demo data script puts everything back.

### ISSUE-14: Free services have limits

- **Vercel**, which hosts the site: the free plan is for personal, non-commercial use.
- **Neon**, which hosts the database: on the free plan, the database goes to sleep after 5 idle minutes, so the first page after a break is slower. The plan includes about 400 hours awake a month.
- **Geoapify**, the place search: the free plan answers 3,000 questions a day and 5 a second. Each search in the app asks three. The limit for a second does not seem to be strict: on 26 December 2026, six students searched at the same moment, and all of them got an answer.
- **OpenFreeMap**, the map: there is no guarantee that it is always available. If the map does not load, places can still be chosen from the suggestions. But for a ride from campus that meets at another spot, such as a gate, the page then only says how far away that is, and not on which side of the campus.

### ISSUE-15: Nothing for trips within the next hour

Groups close before departure (REQ-12), so CampusRide cannot help someone who wants to leave right away.

### ISSUE-16: Two nearby places can count as one journey

This is the accepted cost of the rule in [DEC-4](DECISIONS.md#dec-4-compare-distance-and-hours-not-dates), which also gives an example.

### ISSUE-17: The sign-in limit is shared by everyone on one network

To the server, everyone on the campus network can appear to have the same address. Then more than 20 people cannot sign in within the same minute, and one person can use up the attempts of all others. This follows from the limit in REQ-1. The message says when to try again, and someone who is already signed in is not affected. Place searches have such a shared limit too, so a few accounts on campus can use up the searches of the whole campus for a day. The common places and the pin on the map still work then.

### ISSUE-18: A development tool has a known weakness

`npm audit`, which checks the installed packages for known security problems, reports four moderate findings. All of them are about the development server of esbuild, which is installed together with drizzle-kit, the tool that writes the database migrations. CampusRide never starts that server, and it is not part of the site.

### ISSUE-19: Anyone can create accounts on the demo site

This is the accepted cost of [DEC-21](DECISIONS.md#dec-21-users-can-sign-up-on-the-demo-site). Names are only checked for characters that could mislead others. An email address may belong to someone else, but nothing is ever sent to it. The demo data script deletes these accounts, and from phase 5 on, an administrator can suspend them. One account can start at most 10 groups in a day, and a search shows at most one of them, because of the rule of one group per journey, unless other accounts have taken over the rest. Someone with many accounts could still fill the site with nonsense. To keep someone with many accounts from using up the free place searches of a day for everyone, searches are also limited for each network address. Someone who can use several addresses could still do it. Then the search is not available until the next day, and places can still be chosen from the list of common places or set on the map.

### ISSUE-20: Signing out while the database is down

The browser forgets the session and shows the user as signed out, but the session stays in the database. Someone with a copy of the cookie could go on using it, until nobody has used it for seven days. This is how the sign-in library, Better Auth, behaves.

### ISSUE-21: The session check runs far from the database

Before every page, `src/proxy.ts` checks whether the user is signed in. Vercel runs this file close to the user, for example in Mumbai, while the database is in Singapore. Each page takes a little longer because of that. On 26 December 2026, the profile page took about 0.3 seconds.

### ISSUE-23: The demo runs out of upcoming groups

The groups of the start state are planned from the moment of the reset. For the airport, there is a late cab on every night of the next three weeks. All other groups leave within four days. After that, `npm run demo:live reset` has to run again. It also deletes the accounts that users created. Whoever signs in with a deleted account reads "Incorrect email or password", as after a wrong password. The owner decided on 27 December 2026 to leave it at that.

### ISSUE-24: Searches probably appear in the log of the hosting service for an hour

The trip is part of the address of a search, so that Back, reloading, and links work. What someone types into the place field is part of an address as well, because the browser sends it to `/api/places?text=…`, and so is the position of a pin that was moved (`/api/places/spot?at=…`). CampusRide itself stores nothing about either (REQ-3). Checked on 27 December 2026: on Vercel, which hosts the site, the records that its command-line tool shows only have the path, such as `/search`. But its [documentation](https://vercel.com/docs/logs/runtime) lists the rest of the address, the "Search Params", among the details of a request on its website, where nobody has looked yet. The free plan keeps this log for an hour, and only the project owner can open it.

### ISSUE-25: Who takes over can change while an organiser reads the question

Before an organiser leaves, the page names the member who will take over. If that member leaves before the organiser has pressed the button, the next one takes over, and the organiser is not asked again. The group still has someone in charge, and everyone in it is told who that is. For a booked group, the page also asks the organiser to share the booking details with the person it names, so they may have given them to someone who has left.

### ISSUE-26: Old notifications and removed trips follow a group that is changed later

Once everyone else has left or was removed, an organiser can change the time and the places again (REQ-11). Whoever was in the group before then reads the new time and place in their old notifications, and in My trips if they were removed. The app only saves which group a notification is about, not what it looked like at that time.

### ISSUE-27: Misuse cannot be reported yet

Reports, the pages for an administrator, and suspending a student belong to [phase 5](IMPLEMENTATION_PLAN.md#phase-5-ready-for-real-students), which is not built. The owner decided on 27 December 2026 to leave them out for now ([DEC-14](DECISIONS.md#dec-14-what-an-administrator-can-do)). Until then, an administrator can only do what a student can, and also sees the names of the members in every group. Nobody can stop someone else's group or block an account. The only remedy is the demo data script, which deletes all accounts that users have created.

### ISSUE-28: On a slow connection, some taps seem to do nothing at first

On the page of a ride, after a tap on a line under "Manage your ride", on "Switch to this ride", or on another ride, the old page stays until the next one has arrived. Nothing says that it is loading. Opening a ride from the results or from My trips does show "Loading…". To see it, open a ride of your own, limit the connection in the developer tools of the browser, and tap "Edit this ride". On the live site, the next page took less than a second on 27 December 2026.

### ISSUE-29: Someone who was signed out meanwhile has to find the way to the sign-in page

If a session ends while a form or a question is open, for example because the demo data was reset, pressing its button only says "You're signed out. Please sign in and try again.", without a link. Every link in the navigation then leads to the sign-in page. What was entered in the form is still there for someone who signs in to the same account again. After a reset, that only helps with the dummy accounts, because all others are deleted. Pages that update themselves lead there without any help.

### ISSUE-30: What a screen reader does not say

Checked on 27 December 2026 with Orca 42 and Firefox 148 (TEST-104 and TEST-105). While someone in a ride has its page open, a new request to join appears without being read out, and so does a student who joins or leaves while seats are still free. They are in the lists, and counted at the bell. After creating a ride, switching, or leaving, only the title of the page that opens is read out, such as "Ride to Mysuru Palace". What has happened, such as "You left this ride", stands on that page, but is not read out by itself. One thing is read out too often: whoever has cancelled a request hears "Request cancelled." again with every later change of the free seats, as long as the page stays open. With Chrome instead of Firefox, this version of Orca is silent when a password field or a field with suggestions is reached. That also happens on a plain test page without any code of CampusRide. Other screen readers, such as NVDA, VoiceOver, and TalkBack, have not been tried.

### ISSUE-31: The exact end of a ride to campus is only given as a distance

An organiser can let a ride to campus end at a gate or a hostel (REQ-3). The page of the group shows a map of the pickup, but none of the end. Everyone else only reads "950 m from campus", for example, and has to ask where that is.

### ISSUE-32: With a mouse, the pin stops at the zoom buttons

Someone who drags the pin with a mouse over the zoom buttons of the map loses it there. It follows again as soon as the mouse is back over the map. If they let go on the buttons, the pin stays where it stopped, and that is the place that counts. A finger does not lose the pin. To see it, choose a place, and drag its pin to the upper right corner of the map.

### ISSUE-33: The preview of a shared ride may only say "Sign in"

Many apps show a small preview below a link. To see a ride, someone has to sign in, and the program that makes the preview cannot do that. When the live site was asked like this on 27 December 2026, it answered with the sign-in page, so the preview would say "Sign in · CampusRide", with one sentence about CampusRide. The message above the link does say where the ride goes, and when. To see it, share a ride on WhatsApp. What WhatsApp really shows has not been checked.

## Resolved

- **ISSUE-34:** A pin could be moved any distance, and the place kept its name. In a test on a phone, a ride called "Kempegowda International Airport" was 21 km away from the airport, so a search for the airport did not find it. Resolved on 28 December 2026: the name follows the pin ([DEC-27](DECISIONS.md#dec-27-the-name-of-a-place-follows-its-pin)). TEST-112 and TEST-113 cover it. A ride that was saved before that keeps its old name until someone moves its pin.
- **ISSUE-22:** Nobody could leave or cancel a group. Resolved on 27 December 2026 with [phase 4](IMPLEMENTATION_PLAN.md#phase-4-changing-plans). TEST-54, TEST-55, and TEST-64 cover it.
- **ISSUE-13:** The database rule against a second seat for the same journey ([DEC-19](DECISIONS.md#dec-19-the-database-itself-refuses-a-second-seat)) had not been tried on Neon, which hosts the live database. Resolved on 26 December 2026: it works there. DEC-19 describes the proof.
- **ISSUE-3:** Sharing a group on WhatsApp was undecided. Resolved on 26 December 2026: the project owner approved [DEC-13](DECISIONS.md#dec-13-share-a-group-on-whatsapp).
- **ISSUE-1, ISSUE-2, ISSUE-4, ISSUE-5, and ISSUE-12:** Swapping groups, two labels on a group, the copy of the site for real students, details that change while someone is joining, and the technical design were undecided. Resolved on 26 December 2026: the project owner approved DEC-5, DEC-7, and DEC-16 to DEC-20.
