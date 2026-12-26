import Image from "next/image";
import type { ReactNode } from "react";
import type { Suggestion } from "@/rules/place-search";
import pinIcon from "./pin.svg";

/** The last entry of the list, for places that the search does not know. */
export const byHand = "by hand";
export type Entry = Suggestion | typeof byHand;

/**
 * The list that opens below the place field. The keyboard focus stays in the field, which refers to
 * the entries by their position: the first one has the ID of the list and "-0" at the end.
 */
export function PlaceList({
  id,
  places,
  active,
  typed,
  message,
  isFromServer,
  onChoose,
}: {
  id: string;
  places: Suggestion[];
  active?: Entry;
  typed: string;
  message?: string;
  isFromServer?: boolean;
  onChoose: (entry: Entry) => void;
}) {
  return (
    <div
      // Keeps the focus in the field. Otherwise the list would close before a click on it arrives.
      onMouseDown={(event) => event.preventDefault()}
      className="absolute inset-x-0 top-full z-10 mt-2 overflow-hidden rounded-xl border border-line bg-white shadow-lg"
    >
      {message && <p className="px-4 py-3 text-muted">{message}</p>}
      <div id={id} role="listbox" aria-label="Suggestions">
        <div className="max-h-80 overflow-y-auto">
          {places.map((place, index) => (
            <Option
              key={`${place.name} ${place.latitude}`}
              id={`${id}-${index}`}
              isActive={place === active}
              onChoose={() => onChoose(place)}
            >
              <span className="block font-medium">{place.name}</span>
              <span className="block truncate text-sm text-muted">{place.address}</span>
            </Option>
          ))}
        </div>
        <Option id={`${id}-${places.length}`} isActive={active === byHand} onChoose={() => onChoose(byHand)}>
          <span className="flex items-center gap-3">
            <Image src={pinIcon} alt="" className="h-7 w-auto" />
            <span className="min-w-0">
              <span className="block font-medium">Set the pin on the map</span>
              {typed && <span className="block truncate text-sm text-muted">Name it “{typed}”</span>}
            </span>
          </span>
        </Option>
      </div>
      {isFromServer && (
        <p className="border-t border-line px-4 text-right text-xs text-muted">
          Powered by{" "}
          <a href="https://www.geoapify.com/" target="_blank" className="inline-block py-2 underline">
            Geoapify
          </a>
        </p>
      )}
    </div>
  );
}

function Option({ id, isActive, onChoose, children }: { id: string; isActive: boolean; onChoose: () => void; children: ReactNode }) {
  return (
    <div
      id={id}
      role="option"
      aria-selected={isActive}
      ref={isActive ? (element) => element?.scrollIntoView({ block: "nearest" }) : undefined}
      onClick={onChoose}
      className="cursor-pointer px-4 py-2 not-first:border-t not-first:border-line hover:bg-paper aria-selected:bg-cab/30"
    >
      {children}
    </div>
  );
}
