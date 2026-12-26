import type { ReactNode } from "react";

/* Small drawings that go with a text. Screen readers skip them, because the text says the same. */

function Icon({ children, filled = false }: { children: ReactNode; filled?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-[1.25em] shrink-0"
      fill={filled ? "currentColor" : "none"}
      stroke={filled ? "none" : "currentColor"}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

export const SearchIcon = () => (
  <Icon>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-4-4" />
  </Icon>
);

export const CabIcon = () => (
  <Icon>
    <path d="M5 11 6.500 6.500A2 2 0 0 1 8.400 5h7.200a2 2 0 0 1 1.900 1.500L19 11M4 11h16a1 1 0 0 1 1 1v5H3v-5a1 1 0 0 1 1-1ZM5 17v2M19 17v2M7 14h.01M17 14h.01" />
  </Icon>
);

export const InfoIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5M12 8h.01" />
  </Icon>
);

export const PersonIcon = () => (
  <Icon filled>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20c0-4 3.600-6 8-6s8 2 8 6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z" />
  </Icon>
);

export const BellIcon = () => (
  <Icon>
    <path d="M6 16V10a6 6 0 0 1 12 0v6l1.500 2h-15L6 16ZM10 21h4" />
  </Icon>
);

export const ChatIcon = () => (
  <Icon>
    <path d="M12 3a9 9 0 0 0-7.700 13.600L3 21l4.500-1.200A9 9 0 1 0 12 3Z" />
    <path d="M8.500 11h7M8.500 14h4" />
  </Icon>
);

export const ArrowIcon = () => (
  <Icon>
    <path d="m9 5 7 7-7 7" />
  </Icon>
);

export const ShareIcon = () => (
  <Icon>
    <circle cx="18" cy="5" r="2.500" />
    <circle cx="6" cy="12" r="2.500" />
    <circle cx="18" cy="19" r="2.500" />
    <path d="m8.200 10.700 7.600-4.400M8.200 13.300l7.600 4.400" />
  </Icon>
);
