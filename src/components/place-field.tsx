"use client";

import { useEffect, useEffectEvent, useId, useRef, useState, type KeyboardEvent } from "react";
import type { Place } from "@/rules/places";
import { settings } from "@/settings";
import { inputStyle, Problem } from "./field";
import { PinMap } from "./pin-map";
import { byHand, PlaceList, type Entry } from "./place-list";
import { useDraft } from "./use-draft";
import { useSuggestions } from "./use-suggestions";

/**
 * The end of a trip that is not the campus. Typed text alone is not a place, so "value" is null
 * until someone chooses a suggestion or sets the pin. "problem" says what is wrong with it.
 */
export function PlaceField({
  draftName,
  label,
  value,
  onChange,
  problem,
}: {
  /** Under which name the browser remembers what is only typed, or nothing if it should not. See useDraft. */
  draftName?: string;
  label: string;
  value: Place | null;
  onChange: (value: Place | null) => void;
  problem?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  /**
   * What the student has done here, if anything. "isByHand" means that they set the pin, so the text is only
   * the name of the place, and nothing is searched.
   */
  const [entered, setEntered] = useState<{ typed: string; isByHand: boolean }>();
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState<Entry>();
  /** While someone changes the text, the map is only hidden, so that it continues where it was. */
  const [hadMap, setHadMap] = useState(false);

  const { typed, isByHand } = entered ?? { typed: "", isByHand: false };
  const text = value?.name ?? typed;
  const hasMap = isByHand || value !== null;
  const { places, message, isSearching, isFromServer } = useSuggestions(isOpen ? text : "");
  const entries: Entry[] = [...places, byHand];
  const activeIndex = active ? entries.indexOf(active) : -1;

  let hint = isByHand ? "Pick a spot on the map that’s easy to find, not your home address." : "A spot that’s easy to find, not your home address.";
  if (isByHand && value && !text.trim()) hint = "Now give this place a name.";
  else if (value) hint = "Drag the pin to the exact spot.";

  function open() {
    if (!isByHand) setIsOpen(true);
  }

  function close() {
    setIsOpen(false);
    setActive(undefined);
  }

  useDraft(draftName, entered, setEntered);

  // On a slow phone, someone can be typing before this code has loaded, also over a place from the address.
  const catchUp = useEffectEvent(() => {
    const early = input.current!.value;
    if (value?.name === early) return;
    if (early) setEntered({ typed: early, isByHand: false });
    if (value) onChange(null);
    if (document.activeElement === input.current) open();
  });
  useEffect(() => catchUp(), []);

  function type(newText: string) {
    setEntered({ typed: newText, isByHand });
    setActive(undefined);
    open();
    if (!value) return;
    setHadMap(true);
    onChange(isByHand ? { ...value, name: newText } : null);
  }

  function choose(entry: Entry) {
    close();
    setHadMap(true);
    if (entry === byHand) {
      setEntered({ typed, isByHand: true });
    } else {
      setEntered({ typed: entry.name, isByHand: false });
      onChange({ name: entry.name, latitude: entry.latitude, longitude: entry.longitude });
    }
  }

  function startAgain() {
    setEntered({ typed: "", isByHand: false });
    setIsOpen(true);
    onChange(null);
    input.current?.focus();
  }

  function highlight(index: number) {
    setIsOpen(true);
    setActive(entries[index]);
  }

  function handleKey(event: KeyboardEvent) {
    // While someone puts together a word in Kannada or Hindi, for example, the keys belong to that.
    if (isByHand || event.nativeEvent.isComposing) return;

    switch (event.key) {
      case "ArrowDown":
        highlight((activeIndex + 1) % entries.length);
        break;
      case "ArrowUp":
        highlight((Math.max(activeIndex, 0) - 1 + entries.length) % entries.length);
        break;
      case "Enter":
        if (!isOpen) return;
        // Text alone is not enough, so Enter leads to the first entry instead of sending the form.
        if (active && activeIndex >= 0) choose(active);
        // While nothing has been found yet, it does nothing, because the only entry so far is the pin.
        else if (!isSearching) highlight(0);
        break;
      case "Escape":
        if (!isOpen) return;
        close();
        break;
      default:
        // Any other key belongs to the text.
        setActive(undefined);
        return;
    }
    event.preventDefault();
  }

  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <div className="relative">
        <input
          ref={input}
          id={id}
          value={text}
          onChange={(event) => type(event.target.value)}
          // Not as soon as it has the focus. After a search without a place, the list would cover what is missing.
          onClick={() => !value && open()}
          onBlur={close}
          onKeyDown={handleKey}
          placeholder={isByHand ? "Name this place" : "Airport, station…"}
          maxLength={settings.text.maxPlaceName}
          autoComplete="off"
          spellCheck={false}
          {...(!isByHand && {
            role: "combobox",
            "aria-autocomplete": "list",
            "aria-expanded": isOpen,
            "aria-controls": `${id}-list`,
            "aria-activedescendant": activeIndex >= 0 ? `${id}-list-${activeIndex}` : undefined,
          })}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-problem` : undefined}
          className={`${inputStyle} pr-11`}
        />
        {(text || isByHand) && (
          <button
            type="button"
            aria-label="Clear"
            onClick={startAgain}
            className="absolute top-0 right-0 grid size-11 place-content-center rounded-lg text-2xl text-muted hover:text-ink"
          >
            ×
          </button>
        )}
        {isOpen && (
          <PlaceList
            id={`${id}-list`}
            places={places}
            active={active}
            typed={text.trim()}
            message={message}
            isFromServer={isFromServer}
            onChoose={(entry) => {
              choose(entry);
              // Closes the keyboard of a phone, which would cover the map.
              input.current?.blur();
            }}
          />
        )}
      </div>
      <Problem id={`${id}-problem`}>{problem}</Problem>

      {/* It keeps its room below the open list. Otherwise the form would move just when someone taps the button. */}
      <p role="status" className={`text-sm text-muted ${isOpen ? "opacity-0" : ""}`}>
        {hint}
      </p>
      {/* Screen readers would not notice the list otherwise. */}
      <p role="status" className="sr-only">
        {isOpen && (message ?? `Suggestions: ${places.length}`)}
      </p>
      {(hasMap || hadMap) && (
        <div hidden={!hasMap}>
          <PinMap pin={value} onMove={(point) => onChange({ name: text, ...point })} label={text || "Your place"} />
        </div>
      )}
    </div>
  );
}
