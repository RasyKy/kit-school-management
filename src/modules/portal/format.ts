// Dates on portal pages are shown in Cambodian time whatever the server clock says (CLAUDE.md).
const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Phnom_Penh',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatDateTime(value: string | Date): string {
  return formatter.format(typeof value === 'string' ? new Date(value) : value);
}

// Cambodia has no daylight saving: always UTC+7. The form's date-time field has no time zone, so it
// is read and written in Cambodian time, the same as every date on the page.
const PHNOM_PENH_OFFSET_MS = 7 * 60 * 60 * 1000;

/** An ISO timestamp as "YYYY-MM-DDTHH:mm" in Cambodian time, for an <input type="datetime-local">. */
export function toDateTimeInput(iso: string): string {
  return new Date(new Date(iso).getTime() + PHNOM_PENH_OFFSET_MS).toISOString().slice(0, 16);
}

/** The reverse: "YYYY-MM-DDTHH:mm" in Cambodian time as an ISO timestamp, or null when it is not a date. */
export function fromDateTimeInput(value: string): string | null {
  const date = new Date(`${value}:00+07:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}
