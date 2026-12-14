import type { QuestionType } from '@/generated/prisma/enums';

// FBK-01: the standard questions. Opening forms copies the stored template; this list only fills the
// database the first time (a real install never runs the demo seed). C-03 seeds from it too.
export const DEFAULT_TEMPLATE_NAME = 'Default';

export const DEFAULT_TEMPLATE_QUESTIONS: readonly {
  type: QuestionType;
  text: string;
  required: boolean;
}[] = [
  { type: 'RATING_1_5', text: 'The teacher explained the topics clearly.', required: true },
  { type: 'RATING_1_5', text: 'The pace of the class was right for me.', required: true },
  { type: 'RATING_1_5', text: 'The course materials helped me learn.', required: true },
  { type: 'RATING_1_5', text: 'The class was engaging and I could take part.', required: true },
  { type: 'RATING_1_5', text: 'Students were treated and graded fairly.', required: true },
  { type: 'RATING_1_5', text: 'Overall, I am satisfied with this class.', required: true },
  { type: 'TEXT', text: 'What went well in this class?', required: false },
  { type: 'TEXT', text: 'What could be improved?', required: false },
];
