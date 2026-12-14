import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import prettier from 'eslint-config-prettier/flat';

// Module boundaries: another module may only be imported through its index.ts.
// Each module's own folders (from the ownership table in CLAUDE.md) may use its internals.
const MODULE_FOLDERS = {
  platform: [
    'src/modules/platform/**',
    'src/app/(auth)/**',
    'src/app/(admin)/admin/users/**',
    'src/app/(admin)/admin/timetable-import/**',
    'src/app/api/auth/**',
    'src/app/api/health/**',
    'src/app/api/v1/me/**',
    'src/app/api/v1/users/**',
    'src/app/api/v1/sessions/import/**',
  ],
  schedule: [
    'src/modules/schedule/**',
    'src/app/(portal)/schedule/**',
    'src/app/(admin)/admin/{terms,cohorts,rooms,courses,sections,conflicts}/**',
    'src/app/api/v1/{terms,cohorts,rooms,courses,sections,sessions,timetable,conflicts}/**',
  ],
  feedback: [
    'src/modules/feedback/**',
    'src/app/(portal)/feedback/**',
    'src/app/(admin)/admin/feedback/**',
    'src/app/api/v1/feedback/**',
  ],
  portal: [
    'src/modules/portal/**',
    'src/app/(portal)/{dashboard,announcements}/**',
    'src/app/api/v1/{announcements,dashboard}/**',
    'src/components/{layout,timetable-grid}/**',
  ],
};

const internalsOf = (names) => ({
  patterns: [
    {
      // nav.ts is allowed on purpose: it holds only the module's menu entries, which the app shell reads (D-01).
      group: names.flatMap((name) => [
        `@/modules/${name}/*`,
        `!@/modules/${name}/index`,
        `!@/modules/${name}/nav`,
      ]),
      message:
        'Import another module only through its index.ts (for example "@/modules/feedback"). See CLAUDE.md "Folder layout and ownership".',
    },
  ],
});

const moduleNames = Object.keys(MODULE_FOLDERS);

const moduleBoundaries = [
  // Everything by default: no module internals at all.
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: { 'no-restricted-imports': ['error', internalsOf(moduleNames)] },
  },
  // Each module's own folders: forbid only the other modules' internals.
  ...moduleNames.map((name) => ({
    files: MODULE_FOLDERS[name],
    rules: {
      'no-restricted-imports': [
        'error',
        internalsOf(moduleNames.filter((other) => other !== name)),
      ],
    },
  })),
  // A path inside another module's folder that belongs to platform (A): the timetable import lives
  // under src/app/api/v1/sessions/, which is the schedule module's folder. Must come last to win.
  {
    files: ['src/app/api/v1/sessions/import/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        internalsOf(moduleNames.filter((other) => other !== 'platform')),
      ],
    },
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettier,
  ...moduleBoundaries,
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'coverage/**',
    'next-env.d.ts',
    'src/generated/**',
  ]),
]);

export default eslintConfig;
