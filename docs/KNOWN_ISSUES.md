# Known Issues

This document tracks what is still unresolved: bugs, limitations, risks, and pending decisions. Resolved issues stay here with a note of how they were resolved.

## Pending decisions

None at the moment.

## Risks

### ISSUE-6: Too few groups at the start

With few groups, most searches find nothing, and students go back to WhatsApp. The main answer is a button that shares a group on WhatsApp ([DEC-13](DECISIONS.md#dec-13-share-a-group-on-whatsapp)). Starting with one college and one busy travel date also helps.

### ISSUE-7: Place search may miss some places

Place search uses open map data, such as OpenStreetMap, which volunteers maintain, so some places may be missing. In a trial of ten places in India on 25 December 2026, nine were found in the right spot. The tenth, the brand name of an exam centre, was not found. In such a case, the student can place the pin on the map by hand. The trial used Photon, another search service with the same map data. Geoapify, the service that CampusRide will use, has not been tried yet.

### ISSUE-8: Approvals can be slow

Notifications appear only inside the app, so an organiser who does not open it does not see requests. Open groups avoid this, because nobody has to approve anything, and they are the default.

### ISSUE-13: The rule against a second seat is not proven on Neon

The database itself is meant to refuse a second seat for the same journey (DEC-19). This relies on a PostgreSQL feature that Neon, which hosts the live database, lists as supported. It has not been tried there yet. If it does not work, the locks of DEC-18 still enforce the rule.

## Limitations

### ISSUE-9: Phone numbers can still be collected

Someone could take the last seat of a group, read the numbers, and leave. An organiser could see them early by starting the booking, or by lowering the seats to the current number of members, and then undoing it. The members are told each time, and can report it.

### ISSUE-10: Phone numbers are not checked

Checking them by SMS costs money, so a student can enter a wrong number.

### ISSUE-11: Dummy accounts are shared

Everyone who has the passwords uses the same accounts, including the administrator account, and sees and changes the same made-up data. The demo data script puts everything back.

### ISSUE-14: Free services have limits

- **Vercel**, which hosts the site: the free plan is for personal, non-commercial use.
- **Neon**, which hosts the database: on the free plan, the database goes to sleep after 5 idle minutes, so the first page after a break is slower. The plan includes about 400 hours awake a month.
- **Geoapify**, the place search: the free plan allows 3,000 searches a day and 5 a second.
- **OpenFreeMap**, the map: there is no guarantee that it is always available. If the map does not load, places can still be chosen from the suggestions.

### ISSUE-15: Nothing for trips within the next hour

Groups close before departure (REQ-12), so CampusRide cannot help someone who wants to leave right away.

### ISSUE-16: Two nearby places can count as one journey

This is the accepted cost of the rule in [DEC-4](DECISIONS.md#dec-4-compare-distance-and-hours-not-dates), which also gives an example.

### ISSUE-17: The sign-in limit is shared by everyone on one network

To the server, everyone on the campus network can appear to have the same address. Then more than 20 people cannot sign in within the same minute, and one person can use up the attempts of all others. This follows from the limit in REQ-1. The message says when to try again, and someone who is already signed in is not affected.

### ISSUE-18: A development tool has a known weakness

`npm audit`, which checks the installed packages for known security problems, reports four moderate findings. All of them are about the development server of esbuild, which is installed together with drizzle-kit, the tool that writes the database migrations. CampusRide never starts that server, and it is not part of the site.

### ISSUE-19: Anyone can create accounts on the demo site

This is the accepted cost of [DEC-21](DECISIONS.md#dec-21-users-can-sign-up-on-the-demo-site). Names are only checked for characters that could mislead others. An email address may belong to someone else, but nothing is ever sent to it. The demo data script deletes these accounts, and from phase 5 on, an administrator can suspend them. Someone with many accounts could also use up the free place searches of a day for everyone, because the limit applies to each account separately. TASK-9 has to solve this.

### ISSUE-20: Signing out while the database is down

The browser forgets the session and shows the user as signed out, but the session stays in the database. Someone with a copy of the cookie could go on using it, until nobody has used it for seven days. This is how the sign-in library, Better Auth, behaves.

### ISSUE-21: The session check runs far from the database

Before every page, `src/proxy.ts` checks whether the user is signed in. Vercel runs this file close to the user, for example in Mumbai, while the database is in Singapore. Each page takes a little longer because of that. On 26 December 2026, the profile page took about 0.3 seconds.

## Resolved

- **ISSUE-3:** Sharing a group on WhatsApp was undecided. Resolved on 26 December 2026: the project owner approved [DEC-13](DECISIONS.md#dec-13-share-a-group-on-whatsapp).
- **ISSUE-1, ISSUE-2, ISSUE-4, ISSUE-5, and ISSUE-12:** Swapping groups, two labels on a group, the copy of the site for real students, details that change while someone is joining, and the technical design were undecided. Resolved on 26 December 2026: the project owner approved DEC-5, DEC-7, and DEC-16 to DEC-20.
