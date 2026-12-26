import { LngLatBounds, MapLibreMap, Marker, NavigationControl, setWorkerUrl, type LngLat } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { edgeOf, moveInside, type Area } from "@/rules/area";
import type { Point } from "@/rules/places";
import "./pin-map.css";

/*
 * What pin-map.tsx shows. It loads this file only when a map is needed, because MapLibre, which
 * draws the map, is larger than everything else on the site together.
 */

// A part of MapLibre runs in the background. In a bundled app, it cannot find that file by itself.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());

const bengaluru: Point = { latitude: 12.9716, longitude: 77.5946 };
/** Shows the whole city. */
const farOut = 10;
/** Shows the entrance of a station. */
const closeUp = 15.5;

const arrowKeys: Record<string, [right: number, down: number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

const toLngLat = ({ latitude, longitude }: Point): [number, number] => [longitude, latitude];

type Options = {
  pin: Point | null;
  onMove?: (point: Point) => void;
  within?: Area;
  onReady: () => void;
  onFail: () => void;
};

export function createPinMap(frame: HTMLElement, { pin, onMove, within, onReady, onFail }: Options) {
  const edge = within && edgeOf(within).map(toLngLat);
  const map = new MapLibreMap({
    container: frame,
    // The calmest of the free styles that still names stations and bus stops.
    style: "https://tiles.openfreemap.org/styles/bright",
    ...(edge
      ? { bounds: edge.reduce((bounds, corner) => bounds.extend(corner), new LngLatBounds()), fitBoundsOptions: { padding: 24 } }
      : { center: toLngLat(pin ?? bengaluru), zoom: pin ? closeUp : farOut }),
    // On a phone, one finger scrolls past the map, and two fingers move it.
    cooperativeGestures: true,
    // North stays at the top.
    dragRotate: false,
    maxPitch: 0,
    // The style brings the credits for the map.
    attributionControl: { compact: true },
    locale: { "Map.Title": onMove ? "Map. Press Enter to set the pin in the middle." : "Map" },
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new NavigationControl({ showCompass: false }));

  const element = document.createElement("div");
  element.className = "pin-map-pin";
  element.setAttribute("role", onMove ? "application" : "img");
  element.setAttribute("aria-label", onMove ? "Pin. Move it with the arrow keys." : "Pin");
  const marker = new Marker({ element, anchor: "bottom", draggable: Boolean(onMove) });

  /** Shows the pin at this point, or as close to it as the pin may go. */
  function show(wanted: Point) {
    const point = within ? moveInside(wanted, within) : wanted;
    marker.setLngLat(toLngLat(point));
    if (!element.isConnected) marker.addTo(map);
    return point;
  }

  function letPeopleMoveIt(onMove: (point: Point) => void) {
    const move = ({ lat, lng }: LngLat) => show({ latitude: lat, longitude: lng });
    function drop(position: LngLat) {
      onMove(move(position));
      // Beyond the edge of the map, nobody would see the pin any more.
      if (!map.getBounds().contains(marker.getLngLat())) map.panTo(marker.getLngLat());
    }

    marker.on("drag", () => move(marker.getLngLat()));
    marker.on("dragend", () => drop(marker.getLngLat()));
    // MapLibre only notices a mouse button that is released on the map itself. Next to it, or on the
    // zoom buttons, the pin would stick to the mouse, and nobody would hear about its new position.
    element.addEventListener("mousedown", (event) => {
      // The other buttons open a menu, and nobody would notice when they are released.
      if (event.button !== 0) return event.stopPropagation();
      window.addEventListener("mouseup", () => map.fire("mouseup"), { once: true });
    });

    function place(position: LngLat) {
      drop(position);
      // On a map of the whole city, nobody can see where exactly the pin is.
      if (map.getZoom() < closeUp - 2) map.easeTo({ center: marker.getLngLat(), zoom: closeUp });
    }
    map.on("click", ({ lngLat, originalEvent }) => {
      if (!element.contains(originalEvent.target as Node)) place(lngLat);
    });
    map.getCanvas().addEventListener("keydown", ({ key }) => {
      if (key !== "Enter") return;
      place(map.getCenter());
      element.focus();
    });

    element.tabIndex = 0;
    element.addEventListener("keydown", (event) => {
      const arrow = arrowKeys[event.key];
      if (!arrow) return;
      // Otherwise the page would scroll, and the map would move as well.
      event.preventDefault();
      event.stopPropagation();

      const pixels = event.shiftKey ? 50 : 10;
      const { x, y } = map.project(marker.getLngLat());
      drop(map.unproject([x + arrow[0] * pixels, y + arrow[1] * pixels]));
    });
  }

  if (pin) show(pin);
  if (onMove) letPeopleMoveIt(onMove);

  let folding: ReturnType<typeof setTimeout>;
  map.once("style.load", () => {
    if (edge) drawLine(map, edge);
    onReady();
    // The licences allow the credits to fold into a small "i" after five seconds.
    folding = setTimeout(() => frame.querySelector<HTMLElement>(".maplibregl-compact-show > summary")?.click(), 5_000);
  });
  map.on("error", (event) => {
    // A missing tile only leaves a gap. Without the style, for example, there is no map at all.
    if (!("tile" in event)) onFail();
  });

  return {
    /** For a pin that was not moved on this map, for example after someone chose another place. */
    setPin(point: Point | null) {
      if (!point) {
        marker.remove();
        // Someone who sets the pin next has to see more than one street.
        map.jumpTo({ zoom: farOut });
        return;
      }

      const { lat, lng } = marker.getLngLat() ?? {};
      if (element.isConnected && lat === point.latitude && lng === point.longitude) return;
      show(point);
      map.jumpTo({ center: toLngLat(point), zoom: closeUp });
    },
    remove() {
      clearTimeout(folding);
      map.remove();
    },
  };
}

function drawLine(map: MapLibreMap, coordinates: [number, number][]) {
  map.addLayer({
    id: "edge",
    type: "line",
    source: { type: "geojson", data: { type: "LineString", coordinates } },
    paint: { "line-color": "#1f1b16", "line-width": 2, "line-dasharray": [2, 2] },
  });
}
