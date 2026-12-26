/*
 * All dates and times are Indian time (REQ-3), whatever time zone the server or the browser uses.
 * India has one time zone and no summer time, so it is always 5 and a half hours ahead of UTC.
 */
const timeZone = "Asia/Kolkata";

export const minute = 60_000;
export const hour = 60 * minute;
export const day = 24 * hour;

/** The moment of a date and a time as form fields send them, for example "2026-12-27" and "23:45". */
export function fromIndianTime(date: string, time: string) {
  return new Date(`${date}T${time}:00+05:30`);
}

/** The opposite: the date and the time of a moment, as form fields use them. */
export function toIndianTime(at: Date) {
  const shifted = new Date(at.getTime() + 5.5 * hour).toISOString();
  return { date: shifted.slice(0, 10), time: shifted.slice(11, 16) };
}

/** How many days later the second moment is on an Indian calendar. 11:45 pm to 12:30 am is one day. */
export function calendarDaysBetween(from: Date, to: Date) {
  return (Date.parse(toIndianTime(to).date) - Date.parse(toIndianTime(from).date)) / day;
}

const timeFormat = new Intl.DateTimeFormat("en-IN", { timeZone, hour: "numeric", minute: "2-digit", hourCycle: "h12" });
const dateFormat = new Intl.DateTimeFormat("en-IN", { timeZone, weekday: "short", day: "numeric", month: "short" });
const longDateFormat = new Intl.DateTimeFormat("en-IN", { timeZone, weekday: "long", day: "numeric", month: "long" });
const weekdayFormat = new Intl.DateTimeFormat("en-IN", { timeZone, weekday: "long" });

/** Keeps the parts of a date or time on one line. Otherwise "Sunday 27" and "December" could be apart. */
function unbroken(text: string) {
  return text.replace(",", "").replaceAll(" ", "\u00a0");
}

/** For example "11:45 pm". */
export function formatTime(at: Date) {
  return unbroken(timeFormat.format(at));
}

/** For example "Sun 27 Dec". */
export function formatDate(at: Date) {
  return unbroken(dateFormat.format(at));
}

/** For example "Today, Sat 26 Dec", "Tomorrow, Sun 27 Dec", or "Mon 28 Dec". */
export function formatDay(at: Date, now: Date) {
  return todayOrTomorrow(at, now) + formatDate(at);
}

/** For example "Tomorrow, Sun 27 Dec, 5:00 pm". */
export function formatMoment(at: Date, now: Date) {
  return `${formatDay(at, now)}, ${formatTime(at)}`;
}

/** The same for the middle of a sentence, for example "tomorrow, Sun 27 Dec, 5:00 pm". */
export function inSentence(moment: string) {
  return moment.replace(/^(Yesterday|Today|Tomorrow)/, (word) => word.toLowerCase());
}

/** How long ago something happened, for example "5 minutes ago" or "Yesterday, Fri 25 Dec, 6:10 pm". */
export function formatAgo(at: Date, now: Date) {
  const passed = now.getTime() - at.getTime();
  if (passed < minute) return "Just now";
  return passed < hour ? `${formatDuration(passed)} ago` : formatMoment(at, now);
}

/** The same with the full names, for example "Tomorrow, Sunday 27 December". */
export function formatLongDay(at: Date, now: Date) {
  return todayOrTomorrow(at, now) + unbroken(longDateFormat.format(at));
}

function todayOrTomorrow(at: Date, now: Date) {
  return { [-1]: "Yesterday, ", 0: "Today, ", 1: "Tomorrow, " }[calendarDaysBetween(now, at)] ?? "";
}

/**
 * People easily take 12:30 am on a Monday for the wrong night. For the first hours of a day, this is
 * the day whose night is meant, for example "Sunday". Nothing for any other time.
 */
export function nightOf(at: Date) {
  const isNight = toIndianTime(at).time < "04:00";
  return isNight ? weekdayFormat.format(new Date(at.getTime() - day)) : undefined;
}

/** For example "20 minutes" or "1 hour 10 minutes". */
export function formatDuration(milliseconds: number) {
  const minutes = Math.round(milliseconds / minute);
  return [count(Math.floor(minutes / 60), "hour"), count(minutes % 60, "minute")].filter(Boolean).join(" ") || "0 minutes";
}

function count(number: number, unit: string) {
  return number && `${number} ${unit}${number === 1 ? "" : "s"}`;
}
