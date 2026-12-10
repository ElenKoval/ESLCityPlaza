/** Max students per class */
export const CLASS_CAPACITY = 15;

export const CLASS_FULL_MESSAGE =
  "Class full, please check again later for an available spot.";

/** Sign-up opens this many days before the class (not earlier) */
export const ENROLL_OPEN_DAYS = 42;

/** Class runs 1:00–3:00 PM, so keep it visible until it ends */
export const CLASS_DURATION_MS = 2 * 60 * 60 * 1000;

/** Plaza local calendar dates with no class (Labor Day 2026 only). */
export const CLOSED_CLASS_DATES = new Set(["2026-09-07"]);

export const CLOSED_CLASS_MESSAGE = "No meeting this day — holiday.";

export function classDateKey(value: Date | string) {
  if (value instanceof Date) {
    const y = value.getFullYear();
    const m = String(value.getMonth() + 1).padStart(2, "0");
    const d = String(value.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
  }).format(new Date(value));
}

export function isClosedClassDate(value: Date | string) {
  return CLOSED_CLASS_DATES.has(classDateKey(value));
}

/** Monday = 1, Friday = 5 */
export function isClassWeekday(day: number) {
  return day === 1 || day === 5;
}

/** True if this class start is a Plaza calendar day (Mon/Fri in Los Angeles). */
export function isPlazaCalendarClass(startsAt: string) {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
  }).format(new Date(startsAt));
  return weekday === "Mon" || weekday === "Fri";
}

export function isClassDate(d: Date) {
  return isClassWeekday(d.getDay());
}

export function enrollmentOpensAt(startsAt: string | Date) {
  const start = new Date(startsAt);
  const opens = new Date(start);
  opens.setDate(opens.getDate() - ENROLL_OPEN_DAYS);
  return opens;
}

export function canEnrollNow(startsAt: string | Date, now = new Date()) {
  if (isClosedClassDate(startsAt)) return false;
  const start = new Date(startsAt);
  if (start.getTime() <= now.getTime()) return false;
  return now.getTime() >= enrollmentOpensAt(start).getTime();
}

export function enrollStatus(startsAt: string | Date, now = new Date()) {
  if (isClosedClassDate(startsAt)) return "closed" as const;
  const start = new Date(startsAt);
  if (start.getTime() <= now.getTime()) return "past" as const;
  if (now.getTime() < enrollmentOpensAt(start).getTime()) {
    return "too_early" as const;
  }
  return "open" as const;
}

/**
 * Meeting sign-up is hidden for now (Dec 2026): no Sign up buttons, no
 * "My meetings", no "Who signed up". Everything still works underneath;
 * set to true to bring sign-up back.
 */
export const SIGNUP_ON = false;

/**
 * Capacity limit is off: sign-up never closes and no waitlist starts.
 * Special limits for a meeting are posted in Announcements instead.
 * Set to true to bring the per-meeting capacity back.
 */
export const CAPACITY_LIMIT_ON = false;

export function isClassFull(taken: number, capacity: number) {
  return CAPACITY_LIMIT_ON && taken >= capacity;
}

function signedUpText(taken: number) {
  const n = Math.max(0, taken);
  if (n === 0) return "No one signed up yet";
  if (n === 1) return "1 person signed up";
  return `${n} people signed up`;
}

export function spotsAvailableLabel(taken: number, capacity: number) {
  if (!CAPACITY_LIMIT_ON) return signedUpText(taken);
  const left = Math.max(0, capacity - taken);
  if (left === 0) return CLASS_FULL_MESSAGE;
  if (left === 1) return "1 spot available";
  return `${left} spots available`;
}

export function signedUpCountLabel(taken: number, capacity: number) {
  if (!CAPACITY_LIMIT_ON) return signedUpText(taken);
  const n = Math.max(0, taken);
  const cap = Math.max(0, capacity);
  if (n === 1) return `1 of ${cap} signed up`;
  return `${n} of ${cap} signed up`;
}
