"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Area } from "@/rules/area";
import type { Point } from "@/rules/places";
import { buttonStyles } from "./button-styles";
import type { createPinMap } from "./pin-map-view";

/**
 * A map with one pin. "onMove" gets the new position when someone moves the pin, or sets it for the
 * first time. Without "onMove", the pin is fixed, for showing where a place is. The pin cannot
 * leave the area in "within".
 */
export function PinMap({
  pin,
  onMove,
  within,
  label,
}: {
  pin: Point | null;
  onMove?: (point: Point) => void;
  within?: Area;
  label: string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<ReturnType<typeof createPinMap> | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const hasFailed = state === "failed";

  const move = useEffectEvent((point: Point) => onMove?.(point));
  const create = useEffectEvent((createMap: typeof createPinMap) =>
    createMap(frame.current!, {
      pin,
      within,
      onMove: onMove && ((point) => move(point)),
      onReady: () => setState("ready"),
      onFail: () => setState("failed"),
    }),
  );

  useEffect(() => {
    if (hasFailed) return;
    let created: ReturnType<typeof createPinMap> | undefined;
    let isGone = false;
    import("./pin-map-view")
      .then(({ createPinMap }) => {
        if (isGone) return;
        created = create(createPinMap);
        setMap(created);
      })
      // The file did not arrive, or the browser cannot draw maps.
      .catch(() => setState("failed"));
    return () => {
      isGone = true;
      created?.remove();
      setMap(null);
    };
  }, [hasFailed]);

  const { latitude, longitude } = pin ?? {};
  // Only when the position changes. The name of the place can come while someone is dragging the pin again.
  useEffect(
    () => map?.setPin(latitude === undefined || longitude === undefined ? null : { latitude, longitude }),
    [map, latitude, longitude],
  );

  return (
    <div
      role="group"
      aria-label={label}
      // "isolate" keeps the buttons on the map below everything that opens on top of it.
      className="relative isolate h-64 overflow-hidden rounded-xl border border-line bg-paper sm:h-72"
    >
      {hasFailed ? (
        <div className="grid h-full place-content-center justify-items-center gap-3 px-4 text-center">
          <p role="alert">The map didn’t load. Check your connection and try again.</p>
          <button type="button" onClick={() => setState("loading")} className={buttonStyles.quiet}>
            Try again
          </button>
        </div>
      ) : (
        <>
          <div ref={frame} className="pin-map size-full" />
          {state === "loading" && (
            <p role="status" className="absolute inset-x-0 top-6 text-center text-muted">
              Loading the map…
            </p>
          )}
        </>
      )}
    </div>
  );
}
