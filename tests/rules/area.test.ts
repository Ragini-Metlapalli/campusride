import { expect, test } from "vitest";
import { edgeOf, moveInside } from "@/rules/area";
import { campusPointInput, distanceKm, type Point } from "@/rules/places";
import { settings } from "@/settings";

const { campus } = settings;
const area = { center: campus, radiusKm: campus.areaKm };

const randomPoint = (reach: number): Point => ({
  latitude: campus.latitude + (Math.random() - 0.5) * reach,
  longitude: campus.longitude + (Math.random() - 0.5) * reach,
});

test("a point in the area stays where it is", () => {
  for (let count = 0; count < 1_000; count++) {
    const point = randomPoint(0.02);
    expect(moveInside(point, area)).toBe(point);
  }
});

test("a point outside moves to the edge, in the same direction, and the server accepts it", () => {
  // From just outside to the other side of the world.
  for (const reach of [0.05, 1, 20, 140]) {
    for (let count = 0; count < 5_000; count++) {
      const point = randomPoint(reach);
      if (distanceKm(point, campus) <= campus.areaKm) continue;
      const moved = moveInside(point, area);
      expect(campusPointInput.safeParse(moved).success, JSON.stringify({ point, moved })).toBe(true);
      expect(Math.sign(moved.latitude - campus.latitude)).toBe(Math.sign(point.latitude - campus.latitude));
      expect(Math.sign(moved.longitude - campus.longitude)).toBe(Math.sign(point.longitude - campus.longitude));
      if (reach <= 1) expect(distanceKm(moved, campus)).toBeCloseTo(campus.areaKm, 2);
    }
  }
});

test("the edge that is drawn is the one that counts, all the way round", () => {
  const edge = edgeOf(area);
  for (const point of edge) expect(distanceKm(point, campus)).toBeCloseTo(campus.areaKm, 2);
  expect(distanceKm(edge[0]!, edge.at(-1)!)).toBeLessThan(1e-9);
  expect(distanceKm(edge[0]!, edge[32]!)).toBeCloseTo(2 * campus.areaKm, 2);
});
