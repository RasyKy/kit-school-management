import type { Metadata } from 'next';
import { PageHeader } from '@/components/patterns/page-header';
import { FIXTURE_ENTRIES } from '@/components/timetable-grid/fixtures';
import { TimetableGrid } from '@/components/timetable-grid';
import { messages } from '@/modules/portal/messages';

export const metadata: Metadata = { title: messages.timetable.demoTitle };

// Demo of the timetable grid with example classes (D-02). Any signed-in user may open it; it shows
// no real data. B's timetable pages (B-08) use the same component with data from the API.
export default function TimetableDemoPage() {
  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
      <PageHeader
        title={messages.timetable.demoTitle}
        description={messages.timetable.demoDescription}
      />
      <TimetableGrid entries={FIXTURE_ENTRIES} />
    </main>
  );
}
