import { randomBytes } from "node:crypto";
import { and, asc, between, eq, gt, inArray, notExists, sql } from "drizzle-orm";
import type { z } from "zod";
import { alreadyRiding, leaveFirst, rideNotFound, rideWasCancelled } from "@/messages";
import { groupState, isGroupId, meansMore, timeBeforeDeparture, visibleTo, type groupInput, type Leaving } from "@/rules/groups";
import { requestState } from "@/rules/requests";
import { isSameJourney, rankResults, searchPeriod, type Trip } from "@/rules/trips";
import { settings } from "@/settings";
import type { User } from "./current-user";
import { db, type Transaction } from "./db";
import { formerMembers, groups, memberships, requests, users } from "./db/schema";
import { detailsOf } from "./details";
import {
  changeMembers,
  confirmStudent,
  findGroupsForJourney,
  findRequestsForJourney,
  findRides,
  lockGroups,
  lockStudent,
  tripColumns,
  type LockedGroup,
} from "./memberships";
import { findExit } from "./leaving";
import { withoutValues } from "./reason-of";
import { Refusal } from "./refusal";
import { addRequest, findRequest, findRequestsFor } from "./requests";
import { describeRides, leaveRides } from "./switching";

const { maxNewPerDay } = settings.group;

export type NewGroup = z.infer<ReturnType<typeof groupInput>>;

/**
 * Creates a group with the student as its organiser and first member (REQ-5). Returns its ID.
 * "requestsToWithdraw" is how many of their waiting requests the student has agreed to give up, and "leaving"
 * which groups they have agreed to leave for it (REQ-9).
 */
export function createGroup(studentId: string, { requestsToWithdraw = 0, leaving = [], ...details }: NewGroup) {
  return changeMembers(async (tx) => {
    await lockStudent(tx, studentId);
    const locked = await lockGroups(tx, leaving.map(({ id }) => id));
    const isRecent = and(eq(groups.startedBy, studentId), gt(groups.createdAt, sql`now() - interval '1 day'`));
    if ((await tx.$count(groups, isRecent)) >= maxNewPerDay) {
      throw new Refusal(429, `You can create up to ${maxNewPerDay} rides in 24 hours. Join one, or try again later.`);
    }
    // Part of a link that students share, so it is short and has only letters and digits.
    const id = randomBytes(8).toString("hex");
    const now = new Date();
    const rides = await describeRides(tx, studentId, details, now, "create a new one");
    const waiting = (await findRequestsForJourney(tx, studentId, details, now)).length;
    // Nobody gives up a ride or a request without knowing it. The form asks about both at once, and sends the
    // answer back.
    const isAgreed = isExactly(rides, leaving) && waiting <= requestsToWithdraw;
    if (!isAgreed) {
      const isRideGone = rides.length === 0 && leaving.length > 0;
      const what = [
        ...(isRideGone ? ["You’re not in your other ride any more. Do you still want to create this one?"] : []),
        ...rides.map(({ text }) => text),
        ...(waiting > 0 ? [stillWaiting(waiting)] : []),
      ].join(" ");
      throw new Refusal(409, rides.length > 0 ? `${alreadyRiding} ${what}` : what, {
        ...(waiting > 0 && { requestsToWithdraw: waiting }),
        ...(rides.length > 0 && { yourGroups: rides.map((ride) => ride.id), leaving: rides.map(({ id, seen }) => ({ id, seen })) }),
        ...(isRideGone && { leaving: [] }),
      });
    }
    await leaveRides(tx, studentId, locked, now);
    await addGroup(tx, studentId, { ...details, id }, now);
    return id;
  });
}

function stillWaiting(count: number) {
  const requests = count === 1 ? "waiting request" : `${count} waiting requests`;
  return `If you create your own ride, your ${requests} for this trip will be cancelled.`;
}

/** Whether a student has agreed to leave exactly these groups, and has read what that means for each of them. */
const isExactly = (rides: Leaving, leaving: Leaving) =>
  rides.length === leaving.length && rides.every(({ id, seen }) => leaving.some((left) => left.id === id && !meansMore(seen, left.seen)));

/** Saves a group with its organiser, and returns what confirmStudent does. The demo data script uses it too. */
export async function addGroup(
  tx: Transaction,
  organiserId: string,
  { place, campusPoint, ...details }: NewGroup & { id: string },
  now: Date,
) {
  await tx.insert(groups).values({
    ...details,
    organiserId,
    startedBy: organiserId,
    placeName: place.name,
    placeLatitude: place.latitude,
    placeLongitude: place.longitude,
    campusLatitude: campusPoint.latitude,
    campusLongitude: campusPoint.longitude,
  });
  return confirmStudent(tx, organiserId, { ...details, place, campusPoint }, now, { kind: "created" });
}

/**
 * What joining a group and asking to join it have in common. "enter" does the rest. It runs only if
 * the student is not in the group yet, and the group still takes people (REQ-6). "leaving" are the groups that
 * they give up for it. If they do not get in, they keep them, because nothing is saved then.
 */
function enterGroup(
  studentId: string,
  groupId: string,
  leaving: Leaving,
  enter: (tx: Transaction, group: LockedGroup, now: Date, locked: Map<string, LockedGroup>) => Promise<unknown>,
) {
  return changeMembers(async (tx) => {
    await lockStudent(tx, studentId);
    const locked = await lockGroups(tx, [groupId, ...leaving.map(({ id }) => id)]);
    const group = locked.get(groupId);
    if (!group) throw new Refusal(404, rideNotFound);

    // The clock is read only now, because waiting for the locks can take a moment.
    const now = new Date();
    // Whoever wanted to switch and does not get in has to know whether they still have a ride. They may have lost it
    // in the meantime, or it has left.
    const rides = await findRides(tx, studentId, now);
    const isStillIn = leaving.length > 0 && leaving.every(({ id }) => rides.some((ride) => ride.id === id));
    const refuse = (message: string) => new Refusal(409, isStillIn ? `${message} You still have your current ride.` : message);

    // Someone who presses the button twice is in the group after the first time, which is what they wanted.
    const isMember = and(eq(memberships.groupId, groupId), eq(memberships.userId, studentId));
    if ((await tx.$count(memberships, isMember)) > 0) return;

    if ((await findExit(tx, studentId, groupId)) === "removed") {
      throw refuse("You were removed from this ride, so you can’t join it again.");
    }

    const { isActive, isBooking, hasDeparted, hasClosed, isFull, isAccepting } = groupState(group, now);
    if (!isActive) throw refuse(rideWasCancelled);
    if (hasDeparted) throw refuse("This ride just left.");
    if (hasClosed) throw refuse(`Too late to join. This ride leaves in less than ${timeBeforeDeparture}.`);
    if (isBooking) throw refuse("Too late to join. Booking has just started.");
    if (isFull) throw refuse("This ride just filled up.");
    // Whatever else can close a group one day, nobody gets in then.
    if (!isAccepting) throw refuse("Too late to join. This ride has just closed.");

    await enter(tx, group, now, locked);
  });
}

/** What the page has shown to someone who joins or asks. Without "details", nothing is compared. */
type Seen = { details?: string; leaving?: Leaving };

/** Nobody gets a changed plan without having seen it (DEC-17). The next press then means the new details. */
function checkDetails(group: LockedGroup, details = detailsOf(group)) {
  const current = detailsOf(group);
  if (details === current) return;
  throw new Refusal(409, "This ride has just changed. Check the new details, then try again.", {
    agree: { details: current },
  });
}

/**
 * Gives the student a seat in an open group (REQ-6). If they are in other groups for the journey, they leave
 * them in the same step, but only if they have agreed to exactly that (REQ-9).
 */
export function joinGroup(studentId: string, groupId: string, { details, leaving }: Seen = {}) {
  return enterGroup(studentId, groupId, leaving ?? [], async (tx, group, now, locked) => {
    // approveRequest is the only way into any other group (REQ-7).
    if (group.joining !== "open") throw new Refusal(409, "You need to send a request to join this ride.");
    checkDetails(group, details);
    if (leaving) {
      const rides = await describeRides(tx, studentId, group, now);
      if (!isExactly(rides, leaving)) {
        const question =
          rides.length > 0
            ? `${rides.map(({ text }) => text).join(" ")} Do you still want to switch?`
            : "You’re not in your other ride any more. Do you still want to join this one?";
        throw new Refusal(409, question, { agree: { leaving: rides.map(({ id, seen }) => ({ id, seen })) } });
      }
      await leaveRides(tx, studentId, new Map(leaving.map(({ id }) => [id, locked.get(id)!])), now);
    }
    await confirmStudent(tx, studentId, group, now);
  });
}

/** Asks the organiser of an approval-based group for a seat (REQ-7). */
export function askToJoin(studentId: string, groupId: string, { details }: Seen = {}) {
  return enterGroup(studentId, groupId, [], async (tx, group, now) => {
    if (group.joining !== "approval") throw new Refusal(409, "No request needed. You can join this ride right away.");

    const last = await findRequest(tx, studentId, groupId);
    // Someone who presses the button twice is waiting after the first time, which is what they wanted.
    if (last?.status === "waiting") return;
    if (last?.status === "rejected") {
      throw new Refusal(409, "Your request for this ride was declined, so you can’t send another one.");
    }
    checkDetails(group, details);
    // A request does not secure a seat, so it cannot replace one.
    const yourGroups = await findGroupsForJourney(tx, studentId, group, now);
    if (yourGroups.length > 0) {
      throw new Refusal(409, leaveFirst, { yourGroups: yourGroups.map(({ id }) => id) });
    }
    await addRequest(tx, studentId, group);
  });
}

/** What every student may see of a group (REQ-20). */
const publicColumns = {
  id: groups.id,
  status: groups.status,
  ...tripColumns,
  seats: groups.seats,
  members: db.$count(memberships, eq(memberships.groupId, groups.id)),
  fare: groups.fare,
  joining: groups.joining,
  booking: groups.booking,
  organiserId: groups.organiserId,
  startedBy: groups.startedBy,
  organiser: users.name,
  createdAt: groups.createdAt,
};
export const selectGroups = () => db.select(publicColumns).from(groups).innerJoin(users, eq(users.id, groups.organiserId));

export type Group = Awaited<ReturnType<typeof selectGroups>>[number];

/**
 * The groups that a student can join or ask for a trip, and the ones they are already in for this journey
 * (REQ-4). "isAsked" is for those that they have asked and that have not answered yet. "hasRide" is for those
 * for which they would have to give up a ride. It can be another one than for the search, because two groups count
 * as the same journey up to twice as far apart (DEC-4).
 */
export function searchGroups(studentId: string, wanted: Trip, now: Date) {
  return withoutValues(async () => {
    const { from, to } = searchPeriod(wanted.departsAt);
    const wasRejected = and(eq(requests.groupId, groups.id), eq(requests.userId, studentId), eq(requests.status, "rejected"));
    const rejections = db.select({ id: requests.id }).from(requests).where(wasRejected);
    const wasRemoved = and(eq(formerMembers.groupId, groups.id), eq(formerMembers.userId, studentId), eq(formerMembers.how, "removed"));
    const removals = db.select({ id: formerMembers.id }).from(formerMembers).where(wasRemoved);
    const [candidates, rides, asked] = await Promise.all([
      selectGroups().where(
        and(eq(groups.direction, wanted.direction), between(groups.departsAt, from, to), notExists(rejections), notExists(removals)),
      ),
      findRides(db, studentId, now),
      findAskedGroups(studentId, now),
    ]);
    const yours = rides.filter((ride) => isSameJourney(ride, wanted));
    const isIn = (list: { id: string }[], group: Group) => list.some(({ id }) => id === group.id);
    const open = candidates
      .filter((group) => groupState(group, now).isAccepting && !isIn(yours, group))
      .map((group) => ({
        ...group,
        isAsked: isIn(asked, group),
        hasRide: rides.some((ride) => isSameJourney(ride, group)),
      }));
    return { ...rankResults(open, wanted), yours };
  });
}

/**
 * One group, with only what this user may see of the people in it. Nothing if it does not exist.
 * "yourGroups" are the ones that the user would have to leave for it, because they are for the same journey.
 * "yourRequest" is the last one of this user, and "requests" are those that the organiser sees. "yourExit" is how
 * this user stopped being a member, if they are not back in.
 */
export function findGroup(groupId: string, viewer: Pick<User, "id" | "role">, now: Date) {
  return withoutValues(async () => {
    if (!isGroupId(groupId)) return undefined;
    const [[group], everyone, lastRequest, lastExit] = await Promise.all([
      selectGroups().where(eq(groups.id, groupId)),
      db
        .select({ seatId: memberships.id, id: users.id, name: users.name, phone: users.phone })
        .from(memberships)
        .innerJoin(users, eq(users.id, memberships.userId))
        .where(eq(memberships.groupId, groupId))
        .orderBy(asc(memberships.id)),
      findRequest(db, viewer.id, groupId),
      findExit(db, viewer.id, groupId),
    ]);
    if (!group) return undefined;

    // The number of members has to fit the list of them, also when someone leaves between the two questions.
    const { startedBy, ...shown } = { ...group, members: everyone.length };
    const state = groupState(shown, now);
    const isMember = everyone.some(({ id }) => id === viewer.id);
    const sees = visibleTo({ isMember, isOrganiser: isMember && group.organiserId === viewer.id, role: viewer.role }, state);
    const people = everyone.map(({ seatId, id, name, phone }) => ({
      seatId,
      /** Only for the organiser, who needs it to remove someone. */
      studentId: sees.requests ? id : null,
      name,
      isYou: id === viewer.id,
      isOrganiser: id === group.organiserId,
      phone: sees.numbers ? phone : null,
    }));
    const yourGroups = isMember ? [] : await findGroupsForJourney(db, viewer.id, group, now);
    return {
      ...shown,
      ...state,
      isMember,
      /** Whether this user has taken the group over. Someone who started it can have left, come back, and taken it over. */
      hasTakenOver: sees.requests && (startedBy !== viewer.id || lastExit !== undefined),
      yourGroups,
      yourRequest: lastRequest ? requestState({ ...lastRequest, departsAt: group.departsAt }, now) : null,
      yourExit: isMember ? null : (lastExit ?? null),
      people: sees.names ? people : null,
      requests: sees.requests ? await findRequestsFor(group, viewer.id, now) : null,
    };
  });
}

/**
 * The groups that a student is in: the upcoming ones, soonest first, and the past ones, latest first (REQ-18).
 * "ended" are upcoming ones that were cancelled, or from which the student was removed. They stay until the
 * ride would have left, so that nobody wonders where their trip went.
 */
export function findTrips(studentId: string, now: Date) {
  return withoutValues(async () => {
    const [trips, ended] = await Promise.all([
      selectGroups()
        .innerJoin(memberships, and(eq(memberships.groupId, groups.id), eq(memberships.userId, studentId)))
        .orderBy(asc(groups.departsAt)),
      db
        .select({ ...publicColumns, how: formerMembers.how })
        .from(groups)
        .innerJoin(users, eq(users.id, groups.organiserId))
        .innerJoin(formerMembers, and(eq(formerMembers.groupId, groups.id), eq(formerMembers.userId, studentId)))
        // Neither of them can be undone, so there is one row for each group.
        .where(and(inArray(formerMembers.how, ["cancelled", "removed"]), gt(groups.departsAt, now))),
    ]);
    return {
      ended,
      upcoming: trips.filter(({ departsAt }) => departsAt > now),
      past: trips.filter(({ departsAt }) => departsAt <= now).reverse(),
    };
  });
}

/**
 * The groups that a student has asked, soonest first, with when each request ends (REQ-18). One whose time
 * has run out stays in the list until the group leaves, because nobody tells the student about it (REQ-7).
 */
export function findAskedGroups(studentId: string, now: Date) {
  return withoutValues(async () => {
    const isWaiting = and(eq(requests.groupId, groups.id), eq(requests.userId, studentId), eq(requests.status, "waiting"));
    const asked = await selectGroups()
      .innerJoin(requests, isWaiting)
      .where(and(gt(groups.departsAt, now), eq(groups.status, "active")))
      .orderBy(asc(groups.departsAt));
    return asked.map((group) => ({ ...group, ...requestState({ status: "waiting", departsAt: group.departsAt }, now) }));
  });
}

/** What a student would give up for a group, for the page that asks them. */
export const findRidesToLeave = (studentId: string, trip: Trip, now: Date) =>
  withoutValues(() => describeRides(db, studentId, trip, now));
