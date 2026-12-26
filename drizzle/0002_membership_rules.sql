-- The rules that Drizzle cannot describe in schema.ts (DEC-19). The app checks the same things before
-- it saves anything. These make sure that even a mistake in the app cannot break them.

CREATE EXTENSION IF NOT EXISTS btree_gist;
--> statement-breakpoint

-- Nobody has two seats for the same journey. Two memberships of one student are refused if they go in
-- the same direction, their circles overlap, and their periods overlap. Finished ones do not count.
ALTER TABLE "memberships" ADD CONSTRAINT "one_group_per_journey" EXCLUDE USING gist (
	"user_id" WITH =,
	"direction" WITH =,
	"area" WITH &&,
	"period" WITH &&
) WHERE (NOT "finished");
--> statement-breakpoint

-- No group has more members than seats. The argument is the column that holds the ID of the group.
CREATE FUNCTION "refuse_more_members_than_seats"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	changed_group text := to_jsonb(new) ->> tg_argv[0];
BEGIN
	-- Waits for anyone else who is changing this group, so that the next statement counts their change too.
	PERFORM FROM "groups" WHERE "id" = changed_group FOR NO KEY UPDATE;
	IF (SELECT count(*) FROM "memberships" WHERE "group_id" = changed_group)
		> (SELECT "seats" FROM "groups" WHERE "id" = changed_group)
	THEN
		RAISE EXCEPTION 'A group cannot have more members than seats.'
			USING ERRCODE = 'check_violation', CONSTRAINT = 'no_more_members_than_seats';
	END IF;
	RETURN NULL;
END $$;
--> statement-breakpoint

CREATE TRIGGER "no_more_members_than_seats" AFTER INSERT ON "memberships"
	FOR EACH ROW EXECUTE FUNCTION "refuse_more_members_than_seats"('group_id');
--> statement-breakpoint

CREATE TRIGGER "no_fewer_seats_than_members" AFTER UPDATE OF "seats" ON "groups"
	FOR EACH ROW EXECUTE FUNCTION "refuse_more_members_than_seats"('id');
