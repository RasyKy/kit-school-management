// All UI strings for the portal module (kept in one place so Khmer can be added later).
export const messages = {
  nav: {
    dashboard: 'Dashboard',
    announcements: 'Announcements',
  },
  announcements: {
    titleRequired: 'Enter a title.',
    titleTooLong: 'The title must be at most 120 characters.',
    bodyRequired: 'Enter the announcement text.',
    bodyTooLong: 'The text must be at most 5,000 characters.',
    audienceInvalid: 'Choose who should see this announcement.',
    cohortRequired: 'Choose the batch.',
    cohortNotAllowed: 'A batch can only be chosen when the audience is a batch.',
    cohortMissing: 'This batch does not exist.',
    sectionRequired: 'Choose the class.',
    sectionNotAllowed: 'A class can only be chosen when the audience is a class.',
    sectionMissing: 'This class does not exist.',
    expiresInvalid: 'Enter a valid date and time.',
    notFound: 'This announcement does not exist.',
    cannotPostToAudience: 'You can only post to your own classes.',
    notYourSection: 'You can only post to a class you teach.',
  },
  shell: {
    appName: 'KIT School System',
    skipToContent: 'Skip to content',
    mainNavigation: 'Main navigation',
    openMenu: 'Open menu',
    menuTitle: 'Menu',
    menuDescription: 'Pages you can open',
    signedInAs: 'Signed in as',
    signOut: 'Sign out',
    noPages: 'No pages are available for your account yet.',
  },
  timetable: {
    days: { 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday' },
    daysShort: { 1: 'Mon', 2: 'Tue', 3: 'Wed', 4: 'Thu', 5: 'Fri', 6: 'Sat' },
    gridLabel: 'Weekly timetable, Monday to Saturday, 07:00 to 21:00',
    chooseDay: 'Choose a day',
    timeColumn: 'Time',
    emptyTitle: 'No classes this week',
    emptyDescription: 'Classes appear here once they are scheduled.',
    emptyDay: 'No classes on this day.',
    outside: (count: number) =>
      count === 1
        ? '1 class is not shown because it is on a Sunday or outside 07:00 to 21:00.'
        : `${count} classes are not shown because they are on a Sunday or outside 07:00 to 21:00.`,
    entryLabel: (code: string, title: string, start: string, end: string, room: string) =>
      `${code} ${title}, ${start} to ${end}, room ${room}`,
    teacherPrefix: 'Teacher',
    roomPrefix: 'Room',
    demoTitle: 'Timetable grid demo',
    demoDescription: 'Example data only. The real timetables use the same component.',
  },
} as const;
