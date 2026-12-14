import { describe, expect, it } from 'vitest';
import { DEFAULT_TEMPLATE_QUESTIONS } from './default-template';
import { formStatus } from './form-rules';

const form = {
  opensAt: new Date('2026-12-14T01:00:00Z'),
  closesAt: new Date('2026-12-21T01:00:00Z'),
};

describe('formStatus', () => {
  it('FBK-02 is scheduled before opensAt, open from opensAt, closed from closesAt', () => {
    expect(formStatus(form, new Date(form.opensAt.getTime() - 1))).toBe('scheduled');
    expect(formStatus(form, form.opensAt)).toBe('open');
    expect(formStatus(form, new Date(form.closesAt.getTime() - 1))).toBe('open');
    expect(formStatus(form, form.closesAt)).toBe('closed');
  });
});

describe('default template', () => {
  it('FBK-01 has 6 rating questions followed by 2 text questions', () => {
    expect(DEFAULT_TEMPLATE_QUESTIONS.map((q) => q.type)).toEqual([
      ...Array(6).fill('RATING_1_5'),
      'TEXT',
      'TEXT',
    ]);
  });
});
