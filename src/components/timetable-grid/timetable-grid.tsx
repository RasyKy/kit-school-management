'use client';

import { useState } from 'react';
import { EmptyState } from '@/components/patterns/empty-state';
import { cn } from '@/lib/utils';
import { messages } from '@/modules/portal/messages';
import {
  colourIndex,
  DAYS,
  hourLabels,
  layoutWeek,
  SLOT_COUNT,
  SLOTS_PER_HOUR,
  type Day,
  type TimetableEntry,
} from './grid-layout';

const t = messages.timetable;

// Static class names (Tailwind cannot build them from a variable): one per course colour.
const COLOURS = [
  'border-chart-1 bg-chart-1/15',
  'border-chart-2 bg-chart-2/15',
  'border-chart-3 bg-chart-3/15',
  'border-chart-4 bg-chart-4/15',
  'border-chart-5 bg-chart-5/15',
] as const;

const ROW_STYLE = { gridTemplateRows: `repeat(${SLOT_COUNT}, 1.5rem)` } as const;
const HOURS = hourLabels();

type Props = {
  /** The week's classes, exactly as `GET /timetable/*` returns them. */
  entries: readonly TimetableEntry[];
  /** The day shown first on a phone (1 = Monday). From `md` up every day is shown. */
  initialDay?: Day;
  /** Hide a line that every entry shares, for example the room on a room timetable. */
  hide?: readonly ('room' | 'teacher')[];
};

// Weekly timetable grid (D-02; SCH-07 student, SCH-08 teacher, SCH-09 room). Data comes in by props,
// so the same component serves all three timetables. Mon to Sat, 07:00 to 21:00, 15-minute rows.
// Phone: one day at a time with a day picker. Tablet and up: all six days side by side.
export function TimetableGrid({ entries, initialDay = 1, hide = [] }: Props) {
  const [day, setDay] = useState<Day>(initialDay);
  const week = layoutWeek(entries);
  const showRoom = !hide.includes('room');
  const showTeacher = !hide.includes('teacher');

  if (entries.length === 0) {
    return <EmptyState title={t.emptyTitle} description={t.emptyDescription} />;
  }

  return (
    <div className="space-y-3" data-testid="timetable-grid">
      {/* Phone only: pick the day. */}
      <nav aria-label={t.chooseDay} className="flex gap-1 md:hidden">
        {DAYS.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === day}
            onClick={() => setDay(d)}
            data-testid={`timetable-day-${d}`}
            className={cn(
              'flex-1 rounded-md border px-1 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
              d === day
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-input bg-background text-foreground hover:bg-accent',
            )}
          >
            {t.daysShort[d]}
          </button>
        ))}
      </nav>

      <div className="flex" role="group" aria-label={t.gridLabel}>
        {/* Hour labels. Decorative: every class also states its own time. */}
        <div className="w-12 shrink-0" aria-hidden="true">
          <div className="h-9" />
          <div className="grid" style={ROW_STYLE}>
            {HOURS.map(({ label, row }) => (
              <span
                key={label}
                className="-mt-2 text-xs text-muted-foreground"
                style={{ gridRow: `${row} / span ${SLOTS_PER_HOUR}` }}
              >
                {label}
              </span>
            ))}
          </div>
        </div>

        {DAYS.map((d) => {
          const { placed, lanes } = week.days[d];
          return (
            <section
              key={d}
              aria-labelledby={`timetable-heading-${d}`}
              className={cn('min-w-0 flex-1 border-l', d === day ? 'block' : 'hidden md:block')}
              data-testid={`timetable-day-column-${d}`}
            >
              <h2
                id={`timetable-heading-${d}`}
                className="flex h-9 items-center justify-center border-b text-sm font-medium"
              >
                <span className="md:hidden">{t.days[d]}</span>
                <span className="hidden md:inline">{t.daysShort[d]}</span>
              </h2>
              <ul
                className="relative grid"
                style={{ ...ROW_STYLE, gridTemplateColumns: `repeat(${lanes}, minmax(0, 1fr))` }}
              >
                {HOURS.map(({ label, row }) => (
                  <li
                    key={label}
                    aria-hidden="true"
                    className="border-t"
                    style={{ gridRow: `${row} / span ${SLOTS_PER_HOUR}`, gridColumn: '1 / -1' }}
                  />
                ))}
                {placed.map(({ entry, row, span, lane }) => (
                  <li
                    key={entry.sessionId}
                    aria-label={t.entryLabel(
                      entry.course.code,
                      entry.course.title,
                      entry.start,
                      entry.end,
                      entry.room.code,
                    )}
                    title={`${entry.course.code} ${entry.course.title}\n${entry.start} to ${entry.end}\n${entry.room.code}\n${entry.teacher.name}`}
                    className={cn(
                      'z-10 m-px overflow-hidden rounded-md border-l-4 px-2 py-1 text-xs text-foreground',
                      COLOURS[colourIndex(entry.course.code)],
                    )}
                    style={{ gridRow: `${row} / span ${span}`, gridColumn: lane + 1 }}
                    data-testid="timetable-entry"
                  >
                    <p className="font-medium">{entry.course.code}</p>
                    <p className="truncate">{entry.course.title}</p>
                    <p className="text-muted-foreground">
                      {entry.start} to {entry.end}
                    </p>
                    {showRoom ? (
                      <p className="truncate text-muted-foreground">
                        {t.roomPrefix} {entry.room.code}
                      </p>
                    ) : null}
                    {showTeacher ? (
                      <p className="truncate text-muted-foreground">
                        {t.teacherPrefix}: {entry.teacher.name}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
              {placed.length === 0 ? (
                <p className="p-3 text-center text-xs text-muted-foreground md:hidden">
                  {t.emptyDay}
                </p>
              ) : null}
            </section>
          );
        })}
      </div>

      {week.outside > 0 ? (
        <p className="text-sm text-muted-foreground" data-testid="timetable-outside">
          {t.outside(week.outside)}
        </p>
      ) : null}
    </div>
  );
}
