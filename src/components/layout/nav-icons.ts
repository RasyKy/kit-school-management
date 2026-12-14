import {
  BookOpenIcon,
  BuildingIcon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  ChartColumnIcon,
  ChartPieIcon,
  CircleIcon,
  ClipboardListIcon,
  DoorOpenIcon,
  FileUpIcon,
  GraduationCapIcon,
  HouseIcon,
  LayersIcon,
  MegaphoneIcon,
  MessageSquareTextIcon,
  TriangleAlertIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';

// One icon per menu link, always shown next to its text label (an icon alone is easy to miss).
// Kept here, not in each module's nav.ts, because icons are components and cannot be passed from
// the server layout to the client menu. A page without an entry gets a plain dot.
const ICONS: Record<string, LucideIcon> = {
  '/dashboard': HouseIcon,
  '/announcements': MegaphoneIcon,
  '/schedule': CalendarDaysIcon,
  '/schedule/rooms': DoorOpenIcon,
  '/feedback': MessageSquareTextIcon,
  '/feedback/results': ChartColumnIcon,
  '/admin/users': UsersIcon,
  '/admin/terms': CalendarRangeIcon,
  '/admin/cohorts': GraduationCapIcon,
  '/admin/rooms': BuildingIcon,
  '/admin/courses': BookOpenIcon,
  '/admin/sections': LayersIcon,
  '/admin/timetable-import': FileUpIcon,
  '/admin/conflicts': TriangleAlertIcon,
  '/admin/feedback': ClipboardListIcon,
  '/admin/feedback/reports': ChartPieIcon,
};

export function navIcon(href: string): LucideIcon {
  return ICONS[href] ?? CircleIcon;
}
