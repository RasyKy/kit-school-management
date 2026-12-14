import { describe, expect, it } from 'vitest';
import { activeHref } from './active-href';
import { buildNav, withBadges } from './build-nav';

const hrefs = (role: Parameters<typeof buildNav>[0]) => buildNav(role).map((l) => l.href);

describe('buildNav (PRT-10)', () => {
  it('PRT-10 a student sees their own pages and no admin page', () => {
    const links = hrefs('STUDENT');
    expect(links).toEqual(expect.arrayContaining(['/dashboard', '/announcements', '/schedule']));
    expect(links).toContain('/feedback');
    expect(links.filter((href) => href.startsWith('/admin'))).toEqual([]);
  });

  it('PRT-10 an admin sees the admin pages from every module', () => {
    const links = hrefs('ADMIN');
    expect(links).toEqual(
      expect.arrayContaining([
        '/admin/users',
        '/admin/timetable-import',
        '/admin/terms',
        '/admin/feedback',
      ]),
    );
  });

  it('PRT-10 a teacher sees no user or term administration', () => {
    const links = hrefs('TEACHER');
    expect(links).not.toContain('/admin/users');
    expect(links).not.toContain('/admin/terms');
    expect(links).toContain('/dashboard');
  });

  it('PRT-10 everyday pages come before admin pages and no link repeats', () => {
    const links = hrefs('ADMIN');
    expect(new Set(links).size).toBe(links.length);
    expect(links.indexOf('/dashboard')).toBeLessThan(links.indexOf('/admin/users'));
  });

  it('PRT-10 hides an entry the role has no permission for', () => {
    const only = [
      { href: '/a', label: 'A', permission: 'users.manage' as const },
      { href: '/b', label: 'B', permission: 'announcements.read' as const },
    ];
    expect(buildNav('STUDENT', only)).toEqual([{ href: '/b', label: 'B', admin: false }]);
  });

  it('PRT-10 admin pages are flagged and listed after everyday pages, users first', () => {
    const links = buildNav('ADMIN');
    const firstAdmin = links.findIndex((link) => link.admin);
    expect(links.slice(firstAdmin).every((link) => link.admin)).toBe(true);
    expect(links.slice(0, firstAdmin).some((link) => link.href.startsWith('/admin'))).toBe(false);
    expect(links[firstAdmin]?.href).toBe('/admin/users');
  });
});

describe('activeHref (NFR-10)', () => {
  const links = [
    { href: '/admin/feedback', label: 'Manage forms', admin: true },
    { href: '/admin/feedback/reports', label: 'Reports', admin: true },
    { href: '/schedule', label: 'Timetable', admin: false },
  ];

  it('NFR-10 marks the exact page', () => {
    expect(activeHref('/schedule', links)).toBe('/schedule');
  });

  it('NFR-10 marks the longest matching parent, so only one link is current', () => {
    expect(activeHref('/admin/feedback/reports', links)).toBe('/admin/feedback/reports');
    expect(activeHref('/admin/feedback/reports/7', links)).toBe('/admin/feedback/reports');
    expect(activeHref('/admin/feedback/forms/3', links)).toBe('/admin/feedback');
  });

  it('NFR-10 does not match a different page that only starts with the same letters', () => {
    expect(activeHref('/schedule-old', links)).toBeNull();
    expect(activeHref('/dashboard', links)).toBeNull();
  });
});

describe('withBadges (PRT-13)', () => {
  const links = [
    { href: '/dashboard', label: 'Home', admin: false },
    { href: '/announcements', label: 'Announcements', admin: false },
  ];

  it('PRT-13 puts the unread count on the announcements link only', () => {
    expect(withBadges(links, { '/announcements': 3 })).toEqual([
      { href: '/dashboard', label: 'Home', admin: false },
      { href: '/announcements', label: 'Announcements', admin: false, badge: 3 },
    ]);
  });

  it('PRT-13 shows no badge for zero or for a link without a count', () => {
    expect(withBadges(links, { '/announcements': 0 })).toEqual(links);
    expect(withBadges(links, {})).toEqual(links);
  });
});
