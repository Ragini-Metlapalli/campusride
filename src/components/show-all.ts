/** As the "ref" of an element, this brings it into view when it appears. It could be below the navigation of a phone. */
export const showAll = (element: HTMLElement | null) => element?.scrollIntoView({ block: "nearest" });
