import { campusNote, endsOf, type Trip } from "@/rules/trips";

/**
 * Where a trip starts and ends, joined by the dotted line of our logo. If a group does not meet on the
 * campus itself, it always says so, because nobody should wait at the wrong place.
 */
export function RouteLine({
  trip,
  placeNote,
}: {
  trip: Pick<Trip, "direction" | "place" | "campusPoint">;
  /** What there is to say about the other end. */
  placeNote?: string;
}) {
  const { from, to } = endsOf(trip);
  const notes = [campusNote(trip), placeNote];
  const [fromNote, toNote] = trip.direction === "from_campus" ? notes : notes.toReversed();
  return (
    <span className="grid grid-cols-[auto_1fr] gap-x-3">
      <span aria-hidden="true" className="flex flex-col items-center pt-1.5">
        <span className="size-3 rounded-full border-[3px] border-ink" />
        <span className="my-1 grow border-l-[3px] border-dotted border-ink" />
      </span>
      <End name={from} note={fromNote} className="pb-3" label="From" />
      <span aria-hidden="true" className="flex flex-col items-center pt-1.5">
        <span className="size-3 rounded-full bg-ink" />
      </span>
      <End name={to} note={toNote} label="To" />
    </span>
  );
}

function End({ name, note, label, className = "" }: { name: string; note?: string; label: string; className?: string }) {
  return (
    <span className={`block min-w-0 ${className}`}>
      <span className="sr-only">{label} </span>
      <span className="block font-semibold wrap-anywhere">{name}</span>
      {note && <span className="block text-sm text-muted">{note}</span>}
    </span>
  );
}
