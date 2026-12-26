import { distanceKm, type Point } from "./places";

/** Everything within a distance of a point. On the map, it is a circle. */
export type Area = { center: Point; radiusKm: number };

/** The point itself, or if it lies outside, the point at the edge that is nearest to it. */
export function moveInside(point: Point, { center, radiusKm }: Area): Point {
  let inside = point;
  let distance = distanceKm(point, center);
  // One step ends almost exactly at the edge. Because the earth is round, that can still be a little outside.
  while (distance > radiusKm) {
    const share = (0.9999 * radiusKm) / distance;
    inside = {
      latitude: center.latitude + (inside.latitude - center.latitude) * share,
      longitude: center.longitude + (inside.longitude - center.longitude) * share,
    };
    distance = distanceKm(inside, center);
  }
  return inside;
}

/** The edge of the area, for drawing it. The first point is also the last one. */
export function edgeOf({ center, radiusKm }: Area): Point[] {
  const smallStep = 0.01;
  const height = (smallStep * radiusKm) / distanceKm(center, { ...center, latitude: center.latitude + smallStep });
  const width = (smallStep * radiusKm) / distanceKm(center, { ...center, longitude: center.longitude + smallStep });

  const corners = 64;
  return Array.from({ length: corners + 1 }, (_, index) => {
    const angle = (index / corners) * 2 * Math.PI;
    return {
      latitude: center.latitude + height * Math.cos(angle),
      longitude: center.longitude + width * Math.sin(angle),
    };
  });
}
