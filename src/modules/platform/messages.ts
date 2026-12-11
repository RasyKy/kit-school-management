// All UI strings for the platform module (kept in one place so Khmer can be added later).
export const messages = {
  nav: {
    users: 'Users',
    timetableImport: 'Timetable import',
  },
  auth: {
    loginTitle: 'Sign in',
    loginDescription: 'Use your KIT email and password.',
    emailLabel: 'Email',
    passwordLabel: 'Password',
    submit: 'Sign in',
    submitting: 'Signing in…',
    emailInvalid: 'Enter a valid email address.',
    passwordRequired: 'Enter your password.',
    // Always the same text for a wrong password, an unknown email and an inactive account.
    invalidCredentials: 'Invalid email or password.',
    tooManyAttempts: 'Too many failed attempts. Please wait 15 minutes and try again.',
    genericError: 'Something went wrong. Please try again.',
    logoutPending: 'Signing you out…',
    backToHome: 'Back to home',
  },
} as const;
