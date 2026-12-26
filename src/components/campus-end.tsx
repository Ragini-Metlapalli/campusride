"use client";

import { useId, useState } from "react";
import type { Point } from "@/rules/places";
import { campusNote, type Trip } from "@/rules/trips";
import { settings } from "@/settings";
import { InfoTip } from "./info-tip";
import { PinMap } from "./pin-map";

const { campus } = settings;

/** How the campus end is called for someone who sets the exact spot of their own ride. */
export const spotLabel = (direction: Trip["direction"]) => (direction === "from_campus" ? "Where do you meet?" : "Where does the ride end?");

/**
 * The campus end of a trip, which is always the campus. An organiser can still choose the exact spot,
 * for example a gate or a hostel. Then "onChange" is given. In a search, nobody has to think about it.
 */
export function CampusEnd({ label, value, onChange }: { label: string; value: Point; onChange?: (value: Point) => void }) {
  const id = useId();
  const [isOpen, setIsOpen] = useState(false);
  const note = campusNote({ campusPoint: value });

  return (
    <div role="group" aria-labelledby={`${id}-label`} className="grid gap-1.5">
      <span id={`${id}-label`} className="font-medium">
        {label}
      </span>
      <div className="flex min-h-11 items-center rounded-lg bg-paper pl-3">
        <span className="font-semibold">{campus.name}</span>
        <InfoTip label="About the spot on campus">
          {onChange
            ? `You can move the pin up to ${campus.areaKm} km from campus, for example to your hostel.`
            : `Some rides start or end at a gate or a hostel, up to ${campus.areaKm} km away. Each result shows how far.`}
        </InfoTip>
        {note && <span className="text-sm text-muted">{note}</span>}
        {onChange && (
          <button
            type="button"
            aria-expanded={isOpen}
            aria-controls={`${id}-map`}
            onClick={() => setIsOpen(!isOpen)}
            className="ml-auto min-h-11 rounded-lg px-3 text-sm font-medium text-muted underline underline-offset-4 hover:text-ink"
          >
            {isOpen ? "Done" : "Change"}
          </button>
        )}
      </div>
      {isOpen && onChange && (
        <div id={`${id}-map`} className="grid gap-2">
          <p className="text-sm text-muted">To use a gate or your hostel instead, drag the pin there, inside the circle.</p>
          <PinMap pin={value} onMove={onChange} within={{ center: campus, radiusKm: campus.areaKm }} label={campus.name} />
        </div>
      )}
    </div>
  );
}
