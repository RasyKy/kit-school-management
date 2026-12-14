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
