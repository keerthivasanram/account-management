import { describe, expect, it } from 'vitest';
import { wipTitleFor } from './WorkInProgress';

describe('work in progress pages', () => {
  it('covers the unfinished pages only', () => {
    expect(wipTitleFor('/documents')).toBe('Documents');
    expect(wipTitleFor('/hr/payroll/')).toBe('Month close');
    expect(wipTitleFor('/attendance/register')).toBe('Attendance register');
    expect(wipTitleFor('/attendance')).toBeNull();
    expect(wipTitleFor('/hr')).toBeNull();
    expect(wipTitleFor('/social/posts')).toBeNull();
  });
});
