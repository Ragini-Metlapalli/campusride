import { expect, type Page } from "@playwright/test";

/** Measures that everything on a page can be read and pressed at the width that it has now (TEST-83). */
export async function expectToFit(page: Page) {
  const { content, screen } = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    screen: document.documentElement.clientWidth,
  }));
  expect(content, "nothing sticks out sideways").toBeLessThanOrEqual(screen);
  expect(await overlapping(page), "nothing lies on top of something else").toEqual([]);
  expect(await cutOff(page), "every hint in a field can be read to its end").toEqual([]);
  expect(await silent(page), "a screen reader notices every message that arrives later").toEqual([]);
  // The header has the least room of all. A second line would make the button higher.
  for (const signOut of await page.getByRole("button", { name: "Sign out" }).all()) {
    expect((await signOut.boundingBox())!.height, "the button in the header has one line").toBe(44);
  }

  // Big enough for a finger, apart from the small print with the credits on a map. The circle of a
  // radio button is hidden, and its label is what people press.
  const controls =
    "a:not(.maplibregl-ctrl-attrib a):visible, button:visible, summary:visible, label:has([type=radio]), input:not([type=radio]):visible";
  for (const control of await page.locator(controls).all()) {
    const box = await control.boundingBox();
    expect(box!.height, await control.innerText()).toBeGreaterThanOrEqual(32);
  }
}

/** The hints in empty fields that are longer than their field. */
function cutOff(page: Page) {
  return page.evaluate(() => {
    const pen = document.createElement("canvas").getContext("2d")!;
    return [...document.querySelectorAll<HTMLInputElement>("input[placeholder]")].flatMap((field) => {
      const { font, paddingLeft, paddingRight } = getComputedStyle(field);
      pen.font = font;
      const room = field.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
      return field.clientWidth > 0 && pen.measureText(field.placeholder).width > room ? field.placeholder : [];
    });
  });
}

/** The lines for later messages that are hidden while they are empty. A screen reader misses what arrives in them. */
function silent(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll("[role=status]")]
      .filter((line) => !line.checkVisibility({ visibilityProperty: true }) && !line.closest("details:not([open])"))
      .map((line) => line.outerHTML),
  );
}

/** Texts, icons, and controls that lie on top of each other, so that nobody can read them. */
function overlapping(page: Page) {
  return page.evaluate(() => {
    const isShown = (element: Element) =>
      element.checkVisibility({ visibilityProperty: true }) && !element.closest(".sr-only, .pin-map *");
    const items: { name: string; owner: Element; left: number; right: number; top: number; bottom: number }[] = [];
    function add(name: string, owner: Element, box: DOMRect, margin: number) {
      items.push({ name, owner, left: box.left + 1, right: box.right - 1, top: box.top + margin, bottom: box.bottom - margin });
    }

    const texts = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const { currentNode: node } = texts;
      if (!node.textContent!.trim() || !isShown(node.parentElement!)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      // The lines of a heading are close together, so a little less than the full height counts.
      for (const line of range.getClientRects()) add(node.textContent!, node.parentElement!, line, line.height / 5);
    }
    // An empty "span" is a shape, such as the circles and dots of a route.
    const others = "main svg, main .pin-map, main a, main button, main summary, main input:not([type=radio]), main span:empty";
    for (const element of document.querySelectorAll(others)) {
      if (isShown(element)) add(element.outerHTML, element, element.getBoundingClientRect(), 1);
    }

    return items.flatMap((one, index) =>
      items
        .slice(index + 1)
        .filter((other) => one.left < other.right && other.left < one.right && one.top < other.bottom && other.top < one.bottom)
        .filter((other) => !one.owner.contains(other.owner) && !other.owner.contains(one.owner))
        // The button that clears a field lies in the field on purpose.
        .filter((other) => !one.owner.closest(".relative")?.contains(other.owner))
        .map((other) => `${one.name.slice(0, 50)} | ${other.name.slice(0, 50)}`),
    );
  });
}
