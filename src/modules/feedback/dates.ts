// Dates on the feedback pages are always Phnom Penh time, whatever time zone the computer uses.
// Cambodia is UTC+7 all year (no daylight saving).
const OFFSET = '+07:00';
const OFFSET_MS = 7 * 60 * 60 * 1000;

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Phnom_Penh',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "Mon 14 Dec 2026, 08:00" */
export function formatDateTime(iso: string): string {
  const parts = formatter.formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value;
  return `${get('weekday')} ${get('day')} ${get('month')} ${get('year')}, ${get('hour')}:${get('minute')}`;
}

/** API timestamp to the value of an <input type="datetime-local">: "2026-12-14T08:00". */
export function toInputValue(iso: string): string {
  return new Date(Date.parse(iso) + OFFSET_MS).toISOString().slice(0, 16);
}

/** Value of an <input type="datetime-local"> to an API timestamp. Empty stays empty (the schema rejects it). */
export function fromInputValue(value: string): string {
  return value === '' ? '' : `${value}:00${OFFSET}`;
}
