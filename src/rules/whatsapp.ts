import { seatsText } from "./groups";
import { formatDate, formatTime, nightOf } from "./time";
import { endsOf, type Trip } from "./trips";

/** Opens WhatsApp with the group already typed. The student chooses where to send it (REQ-15). */
export function shareLink(group: Trip & { seatsLeft: number }, address: string) {
  const { from, to } = endsOf(group);
  const night = nightOf(group.departsAt);
  const time = formatTime(group.departsAt) + (night ? ` (late on ${night} night)` : "");
  const text = [
    `Sharing a ride from ${from} to ${to}`,
    `${formatDate(group.departsAt)}, ${time} · ${seatsText(group.seatsLeft)}`,
    `Join here: ${address}`,
  ].join("\n");
  return `https://wa.me/?${new URLSearchParams({ text }).toString().replaceAll("+", "%20")}`;
}

/** Opens a WhatsApp chat with a member of the group (REQ-14). Numbers are saved without the code for India. */
export function chatLink(phone: string) {
  return `https://wa.me/91${phone}`;
}
