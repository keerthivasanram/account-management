// Control panel helpers: the pulse tiles, waiting-age tone, and readable audit actions.

const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/** The seven pulse tiles, each linking to where you'd act on it. */
export const pulseTiles = (o) => {
  const p = o.pulse;
  const hrWaiting = o.waiting.filter((w) => ['leave', 'corrections', 'people_changes'].includes(w.kind)).reduce((n, w) => n + w.count, 0);
  return [
    { id: 'people', label: 'People', value: p.people.active, to: '/hr',
      note: `${p.people.in_today} in today · ${p.people.on_leave_today} on leave${p.people.invited ? ` · ${p.people.invited} invited` : ''}` },
    { id: 'accounts', label: 'Instagram', value: p.accounts.total, to: '/admin/accounts',
      note: `${p.accounts.connected} connected · ${p.accounts.pending} pending`, tone: p.accounts.rejected ? 'warn' : undefined },
    { id: 'publishing', label: 'Publishing', value: p.publishing.scheduled, to: '/social/posts?tab=scheduled',
      note: p.publishing.failed ? `${p.publishing.failed} failed` : `${p.publishing.awaiting_approval} awaiting approval`,
      tone: p.publishing.failed ? 'bad' : undefined },
    { id: 'hr', label: 'HR waiting', value: hrWaiting, to: '/hr', note: 'leave, corrections, changes', tone: hrWaiting ? 'warn' : undefined },
    { id: 'support', label: 'Support', value: p.support.open, to: '/help?scope=all', note: plural(p.support.open, 'open ticket'),
      tone: p.support.open ? 'warn' : undefined },
    { id: 'security', label: 'Security', value: o.security.open_incidents, to: '/admin/security',
      note: `${o.security.incidents_7d} in the last 7 days`, tone: o.security.open_incidents ? 'bad' : undefined },
    { id: 'payroll', label: 'Payroll', value: p.payroll.last_month_status === 'LOCKED' ? 'Closed' : 'Open', to: '/hr/payroll',
      note: `last month (${p.payroll.last_month})`, tone: p.payroll.last_month_status === 'LOCKED' ? undefined : 'warn' },
  ];
};

/** Waiting items: grey under 2 days, amber from 2, red from 5. */
export const waitingTone = (days) => (days >= 5 ? 'bad' : days >= 2 ? 'warn' : 'ok');

/** The Redirect URI to register in the Meta app for a public https address (or '' if not usable). */
export const redirectUriFor = (base) => {
  const b = (base || '').trim().replace(/\/+$/, '');
  return /^https:\/\/[^/\s]+$/.test(b) ? `${b}/api/v1/integrations/instagram/return` : '';
};

const EVENT_TEXT = {
  meta_app_configured: 'set up the Meta app',
  meta_app_removed: 'removed the Meta app',
  post_published: 'published a post',
  post_publish_failed: 'had a post fail to publish',
  employee_profile_updated: 'changed an employee profile',
  employee_invited: 'invited someone',
  employee_invite_cancelled: 'cancelled an invitation',
  employee_offboarded: 'offboarded someone',
  employee_reactivated: 'reactivated someone',
  employee_sessions_revoked: 'signed someone out',
  employees_imported: 'imported employees',
  employees_exported: 'exported the employee list',
  people_change_approved: 'approved a role / team change',
  people_change_rejected: 'rejected a role / team change',
  org_settings_updated: 'changed company policy',
  super_admin_bootstrapped: 'was made super admin from configuration',
  all_sessions_revoked: 'signed everyone out',
  notice_sent: 'sent a company notice',
  payroll_month_locked: 'closed a payroll month',
  payroll_month_reopened: 'reopened a payroll month',
  payroll_exported: 'exported payroll inputs',
  holiday_added: 'added a holiday',
  holiday_removed: 'removed a holiday',
  account_approved: 'approved an Instagram account',
  account_rejected: 'rejected an Instagram account',
  account_assigned: 'reassigned an Instagram account',
  instagram_disconnected: 'disconnected an Instagram account',
};

/** "closed a payroll month (2026-10)" from an audit row. */
export const eventLabel = (e) => {
  const base = EVENT_TEXT[e.action] || e.action.replace(/_/g, ' ');
  const m = e.metadata || {};
  const detail = m.month || m.name || m.title || m.username || m.email || null;
  return detail ? `${base} (${detail})` : base;
};
