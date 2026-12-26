import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { PlaceField } from "@/components/place-field";

const render = (problem?: string) => renderToStaticMarkup(createElement(PlaceField, { label: "To", value: null, onChange: () => {}, problem }));

test("a problem is shown next to the field, and screen readers read it with the field", () => {
  const html = render("Choose a place from the list, or set the pin on the map.");
  const [, id] = html.match(/<p id="([^"]+)"[^>]*>Choose a place from the list, or set the pin on the map\.<\/p>/)!;
  const input = html.match(/<input[^>]*>/)![0];
  expect(input).toContain(`aria-describedby="${id}"`);
  expect(input).toContain('aria-invalid="true"');
});

test("without a problem, the field is not marked as wrong", () => {
  expect(render()).not.toMatch(/aria-(invalid|describedby)=/);
});
