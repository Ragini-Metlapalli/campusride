import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  doublePrecision,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { bookingStatuses, groupStatuses, joiningTypes, waysOut } from "@/rules/groups";
import { notificationKinds } from "@/rules/notifications";
import { requestStatuses } from "@/rules/requests";
import { directions } from "@/rules/trips";

const createdAt = timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = timestamp("updated_at", { withTimezone: true })
  .notNull()
  .defaultNow()
  .$onUpdate(() => new Date());

/*
 * Accounts and sessions. Better Auth reads and writes these four tables, and expects exactly
 * these columns. Only "phone" and "role" are ours.
 */

export const userRole = pgEnum("user_role", ["student", "admin"]);

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  phone: text("phone"),
  role: userRole("role").notNull().default("student"),
  createdAt,
  updatedAt,
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt,
    updatedAt,
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);

export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
    scope: text("scope"),
    password: text("password"),
    createdAt,
    updatedAt,
  },
  (table) => [index("accounts_user_id_idx").on(table.userId)],
);

export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

/*
 * Groups, and who is in them. Whether a group is full, closed, or finished is not saved here. It is
 * worked out from its members and its departure whenever it is needed (DEC-20). What the organiser decides is saved: that it was cancelled,
 * and how far the booking is.
 */

export const tripDirection = pgEnum("trip_direction", directions);
export const joiningType = pgEnum("joining_type", joiningTypes);
export const groupStatus = pgEnum("group_status", groupStatuses);
export const bookingStatus = pgEnum("booking_status", bookingStatuses);
export const wayOut = pgEnum("way_out", waysOut);

export const groups = pgTable(
  "groups",
  {
    id: text("id").primaryKey(),
    status: groupStatus("status").notNull().default("active"),
    /** Whoever started the group, or the member who has taken over since (DEC-6). */
    organiserId: text("organiser_id")
      .notNull()
      .references(() => users.id),
    /** It never changes, so that a successor does not get closer to their own limit of new groups (REQ-5). */
    startedBy: text("started_by")
      .notNull()
      .references(() => users.id),
    direction: tripDirection("direction").notNull(),
    /** The end of the trip that is not the campus. */
    placeName: text("place_name").notNull(),
    placeLatitude: doublePrecision("place_latitude").notNull(),
    placeLongitude: doublePrecision("place_longitude").notNull(),
    /** The exact spot at the campus end. */
    campusLatitude: doublePrecision("campus_latitude").notNull(),
    campusLongitude: doublePrecision("campus_longitude").notNull(),
    departsAt: timestamp("departs_at", { withTimezone: true }).notNull(),
    /** Including the organiser's. */
    seats: smallint("seats").notNull(),
    /** What the organiser expects the whole ride to cost, in rupees. */
    fare: integer("fare"),
    joining: joiningType("joining").notNull().default("open"),
    booking: bookingStatus("booking").notNull().default("not_booked"),
    createdAt,
  },
  (table) => [index("groups_departs_at_idx").on(table.departsAt)],
);

const circle = customType<{ data: string }>({ dataType: () => "circle" });
const period = customType<{ data: string }>({ dataType: () => "tstzrange" });

/**
 * One row for each student who is confirmed in a group. The first one of a group is the organiser's.
 * "direction", "area", and "period" are copied from the group, so that the database itself can refuse
 * a second seat for the same journey. That rule is in the migration "membership_rules" (DEC-19).
 */
export const memberships = pgTable(
  "memberships",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    direction: tripDirection("direction").notNull(),
    area: circle("area").notNull(),
    period: period("period").notNull(),
    /** Set once the group has departed, so that the rule against a second seat ignores it. */
    finished: boolean("finished").notNull().default(false),
  },
  (table) => [
    unique("one_membership_per_group").on(table.groupId, table.userId),
    index("memberships_user_id_idx").on(table.userId),
  ],
);

/**
 * One row each time a seat was given up or taken away before departure. The seat itself is deleted from
 * "memberships", so everything that counts or lists members only finds those who are in the group now.
 */
export const formerMembers = pgTable(
  "former_members",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    how: wayOut("how").notNull(),
    createdAt,
  },
  (table) => [index("former_members_group_id_idx").on(table.groupId), index("former_members_user_id_idx").on(table.userId)],
);

export const requestStatus = pgEnum("request_status", requestStatuses);

/**
 * One row each time a student asks to join an approval-based group (REQ-7). A student who asks the same
 * group again later gets a new one. That the time of a request has run out is not saved (DEC-20).
 */
export const requests = pgTable(
  "requests",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    status: requestStatus("status").notNull().default("waiting"),
    createdAt,
  },
  (table) => [
    // The database itself refuses a second waiting request, even if there is a mistake in the app.
    uniqueIndex("one_waiting_request_per_group")
      .on(table.groupId, table.userId)
      .where(sql`${table.status} = 'waiting'`),
    index("requests_group_id_idx").on(table.groupId),
    index("requests_user_id_idx").on(table.userId),
  ],
);

export const notificationKind = pgEnum("notification_kind", notificationKinds);

/**
 * One row for each person who is told about something (REQ-17). It holds what happened. wordsFor in
 * src/rules/notifications.ts turns that into text.
 */
export const notifications = pgTable(
  "notifications",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    /** Who is told. */
    userId: text("user_id")
      .notNull()
      .references(() => users.id),
    groupId: text("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    kind: notificationKind("kind").notNull(),
    /** Who it is about, or who did it. See wordsFor. Empty if it is only about the reader. */
    personId: text("person_id").references(() => users.id),
    /** The IDs of the other groups that the reader had asked, if those requests ended with it (REQ-8). */
    withdrawnFrom: text("withdrawn_from").array().notNull().default([]),
    /** With a new organiser: whether the ride was booked, and the booking has to be confirmed again (REQ-10). */
    bookingReopened: boolean("booking_reopened").notNull().default(false),
    isRead: boolean("is_read").notNull().default(false),
    createdAt,
  },
  (table) => [index("notifications_user_id_idx").on(table.userId)],
);

/** One row for each attempt that counts towards a limit, such as a sign-in. */
export const attempts = pgTable(
  "attempts",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    /** Who is trying what, for example a network address and the sign-in page. */
    key: text("key").notNull(),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("attempts_key_at_idx").on(table.key, table.at)],
);

/**
 * Holds one row in a database that contains only made-up data. The demo data script empties the
 * database, so a safety check looks for this row first. Real data cannot be deleted by accident.
 */
export const demoMark = pgTable(
  "demo_mark",
  {
    onlyRow: boolean("only_row").primaryKey().default(true),
    markedAt: timestamp("marked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [check("demo_mark_only_row", sql`${table.onlyRow}`)],
);
