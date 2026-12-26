# Known Issues

This document tracks what is still unresolved: bugs, limitations, risks, and pending decisions. Resolved issues stay here with a note of how they were resolved.

## Pending decisions

- [DEC-26](DECISIONS.md#dec-26-the-words-on-the-site): the words on the site are in use, and the owner has not confirmed the final list yet.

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

Checking them by SMS costs money, so a student can enter a wrong number.

### ISSUE-11: Dummy accounts are shared

Everyone who has the passwords uses the same accounts, including the administrator account, and sees and changes the same made-up data. The demo data script puts everything back.

### ISSUE-14: Free services have limits

- **Vercel**, which hosts the site: the free plan is for personal, non-commercial use.
- **Neon**, which hosts the database: on the free plan, the database goes to sleep after 5 idle minutes, so the first page after a break is slower. The plan includes about 400 hours awake a month.
- **Geoapify**, the place search: the free plan answers 3,000 questions a day and 5 a second. Each search in the app asks three. The limit for a second does not seem to be strict: on 26 December 2026, six students searched at the same moment, and all of them got an answer.
- **OpenFreeMap**, the map: there is no guarantee that it is always available. If the map does not load, places can still be chosen from the suggestions.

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

The groups of the start state are planned from the moment of the reset. For the airport, there is a late cab on every night of the next three weeks. All other groups leave within four days. After that, `npm run demo:live reset` has to run again. It also deletes the accounts that users created.

### ISSUE-24: Searches may appear in the log of the hosting service

The trip is part of the address of a search, so that Back, reloading, and links work. CampusRide itself stores nothing about it (REQ-3). Vercel, which hosts the site, may keep requested addresses in its log for a while. This has not been checked yet.

### ISSUE-25: Who takes over can change while an organiser reads the question

Before an organiser leaves, the page names the member who will take over. If that member leaves before the organiser has pressed the button, the next one takes over, and the organiser is not asked again. The group still has someone in charge, and everyone in it is told who that is. For a booked group, the page also asks the organiser to share the booking details with the person it names, so they may have given them to someone who has left.

### ISSUE-26: Old notifications and removed trips follow a group that is changed later

Once everyone else has left or was removed, an organiser can change the time and the places again (REQ-11). Whoever was in the group before then reads the new time and place in their old notifications, and in My trips if they were removed. The app only saves which group a notification is about, not what it looked like at that time.

## Resolved

- **ISSUE-22:** Nobody could leave or cancel a group. Resolved on 27 December 2026 with [phase 4](IMPLEMENTATION_PLAN.md#phase-4-changing-plans). TEST-54, TEST-55, and TEST-64 cover it.
- **ISSUE-13:** The database rule against a second seat for the same journey ([DEC-19](DECISIONS.md#dec-19-the-database-itself-refuses-a-second-seat)) had not been tried on Neon, which hosts the live database. Resolved on 26 December 2026: it works there. DEC-19 describes the proof.
- **ISSUE-3:** Sharing a group on WhatsApp was undecided. Resolved on 26 December 2026: the project owner approved [DEC-13](DECISIONS.md#dec-13-share-a-group-on-whatsapp).
- **ISSUE-1, ISSUE-2, ISSUE-4, ISSUE-5, and ISSUE-12:** Swapping groups, two labels on a group, the copy of the site for real students, details that change while someone is joining, and the technical design were undecided. Resolved on 26 December 2026: the project owner approved DEC-5, DEC-7, and DEC-16 to DEC-20.
