import { describe, expect, it } from 'vitest';
import { eventLabel, pulseTiles, waitingTone } from './superAdminModel';

const overview = {
  pulse: {
    people: { active: 12, invited: 2, in_today: 9, on_leave_today: 1 },
    accounts: { total: 40, connected: 30, pending: 8, approved: 2, rejected: 0 },
    publishing: { scheduled: 5, awaiting_approval: 3, published: 20, failed: 1 },
    support: { open: 2 },
    payroll: { last_month: '2026-10', last_month_status: 'OPEN' },
  },
  security: { open_incidents: 0, incidents_7d: 1 },
  waiting: [{ kind: 'leave', count: 2 }, { kind: 'corrections', count: 1 }, { kind: 'posts', count: 3 }],
};

describe('control panel', () => {
  it('builds seven pulse tiles with the right tones', () => {
    const t = Object.fromEntries(pulseTiles(overview).map((x) => [x.id, x]));
    expect(Object.keys(t)).toEqual(['people', 'accounts', 'publishing', 'hr', 'support', 'security', 'payroll']);
    expect(t.people.note).toBe('9 in today · 1 on leave · 2 invited');
    expect(t.publishing.tone).toBe('bad');        // a failed post
    expect(t.hr.value).toBe(3);                   // leave + corrections, not posts
    expect(t.payroll.value).toBe('Open');
    expect(t.security.tone).toBeUndefined();
  });
  it('waiting ages turn amber then red', () => {
    expect(waitingTone(0)).toBe('ok');
    expect(waitingTone(2)).toBe('warn');
    expect(waitingTone(6)).toBe('bad');
  });
  it('audit events read as sentences', () => {
    expect(eventLabel({ action: 'payroll_month_locked', metadata: { month: '2026-10' } })).toBe('closed a payroll month (2026-10)');
    expect(eventLabel({ action: 'something_new' })).toBe('something new');
  });
});

import { redirectUriFor } from './superAdminModel';

describe('redirectUriFor', () => {
  it('builds the return address only for a bare https origin', () => {
    expect(redirectUriFor('https://abc.ngrok-free.app/')).toBe('https://abc.ngrok-free.app/api/v1/integrations/instagram/return');
    expect(redirectUriFor('http://abc.ngrok-free.app')).toBe('');
    expect(redirectUriFor('https://abc.app/path')).toBe('');
    expect(redirectUriFor('')).toBe('');
  });
});
