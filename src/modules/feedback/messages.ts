// All UI strings for the feedback module (kept in one place so Khmer can be added later).
export const messages = {
  nav: {
    giveFeedback: 'Give feedback',
    myResults: 'My feedback results',
    manageForms: 'Feedback forms',
    reports: 'Feedback reports',
  },
  submit: {
    formNotFound: 'Feedback form not found.',
    notEnrolled: 'You can only give feedback for classes you are enrolled in.',
    notOpen: 'This feedback form is not open right now.',
    alreadySubmitted: 'Already submitted',
    invalidAnswers: 'Some answers are missing or not valid.',
    answersRequired: 'Answer at least one question.',
    oneValue: 'Give exactly one answer value.',
    ratingRange: 'Choose a rating from 1 to 5.',
    textTooLong: 'Keep your answer under 2000 characters.',
    unknownQuestion: 'This question is not on the form.',
    duplicateQuestion: 'This question was answered twice.',
    wrongType: 'This answer does not match the question type.',
    required: 'This question is required.',
  },
} as const;
