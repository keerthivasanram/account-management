import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import PageHeader from '../../components/ui/PageHeader';
import MetricCard from '../../components/ui/MetricCard';
import StatusBadge from '../../components/ui/StatusBadge';
import PrimaryButton from '../../components/ui/PrimaryButton';
import SecondaryButton from '../../components/ui/SecondaryButton';
import ConfirmationDialog from '../../components/ui/ConfirmationDialog';
import ErrorState from '../../components/ui/ErrorState';
import LoadingState from '../../components/ui/LoadingState';
import FormField from '../../components/ui/FormField';
import {
  Crown, ShieldCheck, AlertTriangle, Info, Database, Siren, Users, CheckCircle2, XCircle, Instagram, Share2,
  LifeBuoy, FileSpreadsheet, Clock, ChevronRight, UserCheck,
} from 'lucide-react';
import { eventLabel, pulseTiles, waitingTone } from './superAdminModel';
import Chevron3D from '../../components/three/Chevron3D';
import CountUp from '../../components/motion/CountUp';
import MetaAppPanel from './MetaAppPanel';

const TABS = [
  ['overview', 'Overview'],
  ['admins', 'Admins & roles'],
  ['settings', 'Company policy'],
  ['integrations', 'Integrations'],
  ['health', 'System health'],
  ['audit', 'Audit search'],
];

const errText = (err, fb) => err?.response?.data?.detail || fb;
const fmt = (iso) => (iso ? new Date(iso).toLocaleString() : '—');
const Panel = ({ title, children, action }) => (
  <section className="bg-white border border-[#E6EAF0] rounded-xl shadow-soft p-5">
    <header className="flex items-center justify-between mb-4 gap-3">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      {action}
    </header>
    {children}
  </section>
);

/* ------------------------------------------------------------------ Overview */
const TILE_ICON = { people: UserCheck, accounts: Instagram, publishing: Share2, hr: Clock, support: LifeBuoy, security: ShieldCheck, payroll: FileSpreadsheet };

const PulseTile = ({ tile }) => {
  const Icon = TILE_ICON[tile.id] || Users;
  return (
    <Link to={tile.to} className="group k-lift bg-white border border-[#E6EAF0] rounded-xl shadow-soft p-4 flex flex-col gap-2 hover:border-brand-200 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
      <span className="flex items-center justify-between">
        <span className="text-[13px] text-slate-500">{tile.label}</span>
        <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${tile.tone === 'warn' ? 'bg-amber-50 text-amber-700' : tile.tone === 'bad' ? 'bg-rose-50 text-rose-700' : 'bg-brand-50 text-brand-700'}`}>
          <Icon className="w-4 h-4" aria-hidden="true" />
        </span>
      </span>
      <span className="text-2xl font-semibold tabular-nums text-slate-900"><CountUp value={tile.value} /></span>
      <span className={`text-xs ${tile.tone === 'bad' ? 'text-rose-700' : tile.tone === 'warn' ? 'text-amber-800' : 'text-slate-500'}`}>{tile.note}</span>
    </Link>
  );
};

const OverviewTab = ({ flash }) => {
  const [data, setData] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.superAdmin.getOverview().then((r) => setData(r.data)).catch((e) => flash(false, errText(e, 'Failed to load.'))); }, []);
  if (!data) return <LoadingState message="Loading the control panel..." />;

  const revokeAll = async () => {
    setBusy(true);
    try {
      const r = await api.superAdmin.revokeAllSessions();
      flash(true, `Signed out ${r.data.employees_affected} employee(s). ${r.data.note}`);
      setConfirm(false);
    } catch (e) {
      flash(false, errText(e, 'Revocation failed.'));
    } finally {
      setBusy(false);
    }
  };

  const tiles = pulseTiles(data);
  const totalWaiting = data.waiting.reduce((n, w) => n + w.count, 0);

  return (
    <div className="space-y-6">
      <section aria-label="Company pulse">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Company pulse</h2>
        <div className="k-stagger grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
          {tiles.map((t) => <PulseTile key={t.id} tile={t} />)}
        </div>
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2">
          <Panel title={`Waiting across the company${totalWaiting ? ` (${totalWaiting})` : ''}`} action={<span className="text-[11px] text-[#64748B]">oldest first</span>}>
            {data.waiting.length === 0 ? (
              <p className="text-sm text-[#15803D] flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Nothing is waiting on anyone.</p>
            ) : (
              <ul className="divide-y divide-[#F1F5F9]">
                {data.waiting.map((w) => {
                  const tone = waitingTone(w.oldest_days);
                  return (
                    <li key={w.kind}>
                      <Link to={w.link} className="py-3 flex items-center gap-3 rounded-lg hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500">
                        <span className={`min-w-[2.25rem] h-9 px-2 rounded-lg text-sm font-semibold tabular-nums flex items-center justify-center ${tone === 'bad' ? 'bg-rose-50 text-rose-700' : tone === 'warn' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>{w.count}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-slate-900">{w.label}</span>
                          <span className="block text-xs text-slate-500">Waiting on {w.owner} · oldest {w.oldest_days === 0 ? 'today' : `${w.oldest_days} day${w.oldest_days === 1 ? '' : 's'}`}</span>
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-300" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
        <Panel title="Who holds which role">
          <ul className="space-y-1.5">
            {data.roles.map((r) => (
              <li key={r.role} className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2 text-slate-700">{r.role === 'super_admin' ? <Crown className="w-4 h-4 text-amber-600" aria-hidden="true" /> : <Users className="w-4 h-4 text-slate-400" aria-hidden="true" />}{r.label}</span>
                <span className="font-semibold tabular-nums text-slate-900">{r.count}</span>
              </li>
            ))}
          </ul>
          <Link to="/super-admin?tab=admins" className="mt-3 inline-block text-xs font-medium text-brand-700 hover:underline">Manage admins &amp; Senior HR</Link>
        </Panel>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Panel title="Configuration & security posture">
          <div className="grid grid-cols-3 gap-3 mb-4 text-xs">
            <div className="p-3 rounded-md border border-[#E5E7EB]"><p className="text-[#64748B]">Open incidents</p><p className="text-lg font-semibold text-slate-900 tabular-nums">{data.security.open_incidents}</p></div>
            <div className="p-3 rounded-md border border-[#E5E7EB]"><p className="text-[#64748B]">Incidents (7d)</p><p className="text-lg font-semibold text-slate-900 tabular-nums">{data.security.incidents_7d}</p></div>
            <div className="p-3 rounded-md border border-[#E5E7EB]"><p className="text-[#64748B]">MFA required</p><p className="text-lg font-semibold text-slate-900">{data.security.require_mfa ? 'Yes' : 'No'}</p></div>
          </div>
          {data.warnings.length === 0 ? (
            <p className="text-xs text-[#15803D] flex items-center gap-1.5"><CheckCircle2 className="w-4 h-4" /> No configuration warnings.</p>
          ) : (
            <ul className="space-y-2">
              {data.warnings.map((w) => (
                <li key={w.text} className={`text-xs p-2.5 rounded-md border flex gap-2 ${w.level === 'warning' ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]' : 'bg-[#F8FAFC] border-[#E5E7EB] text-[#475569]'}`}>
                  {w.level === 'warning' ? <AlertTriangle className="w-4 h-4 shrink-0" /> : <Info className="w-4 h-4 shrink-0" />}
                  <span>{w.text}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Privileged changes" action={<Link to="/super-admin?tab=audit" className="text-[11px] font-medium text-brand-700 hover:underline">Search the audit log</Link>}>
          {data.privileged_events.length === 0 ? <p className="text-xs text-[#64748B]">No privileged changes yet.</p> : (
            <ul className="divide-y divide-[#F1F5F9]">
              {data.privileged_events.map((e) => (
                <li key={e.id} className="py-2 text-xs flex justify-between gap-3">
                  <span className="min-w-0 truncate"><span className="font-medium text-slate-900">{e.actor_name}</span> <span className="text-[#64748B]">{eventLabel(e)}</span></span>
                  <span className="text-[#94A3B8] shrink-0">{fmt(e.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <Panel title="Emergency actions">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[#64748B] max-w-xl">Suspect a leaked session or a compromised device? Sign every employee out immediately. You stay signed in. Supabase sessions also need revoking in the Supabase dashboard.</p>
          <SecondaryButton danger icon={Siren} onClick={() => setConfirm(true)}>Sign everyone out</SecondaryButton>
        </div>
      </Panel>
      <ConfirmationDialog isOpen={confirm} onClose={() => setConfirm(false)} onConfirm={revokeAll} danger loading={busy}
        title="Sign out every employee?" confirmText="Sign everyone out"
        message="All backend-issued sessions except yours are revoked now. Employees must sign in again." />
    </div>
  );
};

/* ------------------------------------------------------------------ Admins */
const AdminsTab = ({ flash }) => {
  const { employee: me } = useAuth();
  const [admins, setAdmins] = useState([]);
  const [everyone, setEveryone] = useState([]);
  const [promote, setPromote] = useState({ id: '', role: 'admin' });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [ov, emps] = await Promise.all([api.superAdmin.getOverview(), api.admin.listEmployees({ status: 'ACTIVE' })]);
    setAdmins(ov.data.admins);
    setEveryone(emps.data.filter((e) => !['admin', 'super_admin', 'hr_senior'].includes(e.role)));
  };
  useEffect(() => { load().catch((e) => flash(false, errText(e, 'Failed to load admins.'))); }, []);

  const setRole = async (id, role, name) => {
    setBusy(true);
    try {
      await api.admin.updateEmployee(id, { role });
      flash(true, `${name} is now ${role.replace('_', ' ')}.`);
      setPromote({ id: '', role: 'admin' });
      await load();
    } catch (e) {
      flash(false, errText(e, 'Role change failed.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Panel title="Grant admin or Senior HR access">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-end">
          <FormField label="Employee" className="flex-1">
            <select className="enterprise-input w-full" value={promote.id} onChange={(e) => setPromote({ ...promote, id: e.target.value })}>
              <option value="">Choose an active employee…</option>
              {everyone.map((e) => <option key={e.id} value={e.id}>{e.full_name} ({e.employee_code}) · {e.role_label}</option>)}
            </select>
          </FormField>
          <FormField label="Role">
            <select className="enterprise-input" value={promote.role} onChange={(e) => setPromote({ ...promote, role: e.target.value })}>
              <option value="admin">Admin (operations)</option>
              <option value="hr_senior">Senior HR (people)</option>
              <option value="super_admin">Super Admin</option>
            </select>
          </FormField>
          <PrimaryButton disabled={!promote.id} loading={busy}
            onClick={() => setRole(promote.id, promote.role, everyone.find((e) => e.id === promote.id)?.full_name)}>Grant</PrimaryButton>
        </div>
        <p className="text-xs text-[#64748B] mt-3">Admins run Instagram accounts, clients and security. Senior HR runs people, teams, attendance and payroll. Neither can touch other admins, company policy or system settings. Every change is audit-logged.</p>
      </Panel>
      <Panel title={`Admins & Senior HR (${admins.length})`}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-[11px] uppercase tracking-wider text-[#64748B] border-b border-[#E5E7EB]">
              <th className="py-2 pr-3 font-medium">Person</th><th className="py-2 pr-3 font-medium">Role</th><th className="py-2 pr-3 font-medium">Last login</th><th className="py-2 font-medium text-right">Change</th>
            </tr></thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.id} className="border-b border-[#F1F5F9]">
                  <td className="py-2.5 pr-3"><p className="font-medium text-slate-900">{a.full_name}</p><p className="text-xs text-[#64748B]">{a.email}</p></td>
                  <td className="py-2.5 pr-3"><StatusBadge status={a.role} text={a.role_label} />{!a.is_active && <StatusBadge status="OFFBOARDED" className="ml-1" />}</td>
                  <td className="py-2.5 pr-3 text-xs text-[#64748B]">{fmt(a.last_login_at)}</td>
                  <td className="py-2.5 text-right">
                    {a.id === me?.id ? <span className="text-xs text-[#94A3B8]">You</span> : (
                      <select className="enterprise-input !h-8 text-xs" value={a.role} disabled={busy}
                        onChange={(e) => setRole(a.id, e.target.value, a.full_name)}>
                        <option value="super_admin">Super Admin</option>
                        <option value="admin">Admin</option>
                        <option value="hr_senior">Senior HR</option>
                        <option value="hr_junior">Demote to Junior HR</option>
                        <option value="manager">Demote to Team Lead</option>
                        <option value="employee">Demote to Employee</option>
                      </select>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
};

const NEWLINE = String.fromCharCode(10);

/* ------------------------------------------------------------------ Settings */
const SettingsTab = ({ flash }) => {
  const [items, setItems] = useState(null);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);
  const load = () => api.superAdmin.getSettings().then((r) => {
    setItems(r.data);
    setDraft(Object.fromEntries(r.data.map((s) => [s.key, s.value])));
  });
  useEffect(() => { load().catch((e) => flash(false, errText(e, 'Failed to load settings.'))); }, []);
  if (!items) return <LoadingState message="Loading policy..." />;

  const changed = items.filter((s) => JSON.stringify(s.value) !== JSON.stringify(draft[s.key]));
  const save = async () => {
    setBusy(true);
    try {
      await api.superAdmin.updateSettings(Object.fromEntries(changed.map((s) => [s.key, draft[s.key]])));
      flash(true, `Saved ${changed.length} setting(s).`);
      await load();
    } catch (e) {
      flash(false, errText(e, 'Could not save settings.'));
    } finally {
      setBusy(false);
    }
  };

  const input = (s) => {
    const v = draft[s.key];
    if (typeof s.default === 'boolean') {
      return (
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input type="checkbox" className="w-4 h-4 accent-brand-700" checked={!!v} onChange={(e) => setDraft({ ...draft, [s.key]: e.target.checked })} />
          <span className="text-sm text-slate-900">{v ? 'On' : 'Off'}</span>
        </label>
      );
    }
    if (typeof s.default === 'number') {
      return (
        <span className="inline-flex items-center gap-2">
          <input type="number" aria-label={s.label} className="enterprise-input w-32" value={v} onChange={(e) => setDraft({ ...draft, [s.key]: e.target.value === '' ? '' : Number(e.target.value) })} />
          {s.unit && <span className="text-xs text-[#64748B]">{s.unit}</span>}
        </span>
      );
    }
    if (Array.isArray(s.default)) {
      // List settings (e.g. content ideas): one item per line
      const text = Array.isArray(v) ? v.join(NEWLINE) : v;
      return (
        <div>
          <textarea rows={8} className="w-full text-sm text-slate-900 p-2.5 border border-[#E5E7EB] rounded-lg focus:outline-none focus:border-brand-700 focus:ring-1 focus:ring-brand-700"
            aria-label={s.key.replace(/_/g, ' ')} value={text}
            onChange={(e) => setDraft({ ...draft, [s.key]: e.target.value.split(NEWLINE) })} />
          <p className="text-xs text-[#64748B] mt-1">{(Array.isArray(v) ? v : []).filter((x) => x.trim()).length} items · one per line</p>
        </div>
      );
    }
    if (typeof s.default === 'object') {
      return (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {Object.keys(s.default).map((k) => (
            <label key={k} className="text-xs text-[#64748B] space-y-1">
              <span className="block capitalize">{k.toLowerCase()}</span>
              <input type="number" min={0} max={365} className="enterprise-input w-full" value={v[k]}
                onChange={(e) => setDraft({ ...draft, [s.key]: { ...v, [k]: Number(e.target.value) } })} />
            </label>
          ))}
        </div>
      );
    }
    return <input aria-label={s.label} className="enterprise-input w-full max-w-sm" value={v} placeholder={s.unit === 'HH:MM' ? 'Empty = flexible' : undefined} onChange={(e) => setDraft({ ...draft, [s.key]: e.target.value })} />;
  };

  const sections = items.reduce((acc, it) => {
    (acc[it.section] = acc[it.section] || []).push(it);
    return acc;
  }, {});
  const isChanged = (it) => JSON.stringify(it.value) !== JSON.stringify(draft[it.key]);
  const isDefault = (it) => JSON.stringify(draft[it.key]) === JSON.stringify(it.default);

  return (
    <div className="space-y-5">
      <div className="sticky top-16 z-20 -mx-1 px-1 py-2 bg-[#F5F6F9]/90 backdrop-blur flex flex-wrap items-center gap-2">
        <nav aria-label="Policy sections" className="flex flex-wrap gap-1.5 mr-auto">
          {Object.keys(sections).map((name) => (
            <a key={name} href={`#policy-${name.replace(/\s+/g, '-').toLowerCase()}`}
              className="h-8 px-3 inline-flex items-center rounded-full text-xs font-medium bg-white ring-1 ring-slate-200 text-slate-700 hover:ring-brand-300">{name}</a>
          ))}
        </nav>
        {changed.length > 0 && <SecondaryButton size="sm" onClick={() => setDraft(Object.fromEntries(items.map((x) => [x.key, x.value])))}>Discard</SecondaryButton>}
        <PrimaryButton size="sm" disabled={!changed.length} loading={busy} onClick={save}>Save{changed.length ? ` ${changed.length} change${changed.length === 1 ? '' : 's'}` : ''}</PrimaryButton>
      </div>
      {Object.entries(sections).map(([name, list]) => (
        <Panel key={name} title={<span id={`policy-${name.replace(/\s+/g, '-').toLowerCase()}`} className="scroll-mt-32">{name}</span>}>
          <div className="divide-y divide-[#F1F5F9] -mt-2">
            {list.map((it) => (
              <div key={it.key} className="py-4 grid grid-cols-1 md:grid-cols-[20rem_1fr] gap-3">
                <div>
                  <p className="text-sm font-medium text-slate-900 flex items-center gap-2">
                    {it.label}
                    {isChanged(it) && <span className="w-2 h-2 rounded-full bg-amber-500" title="Unsaved change" aria-label="Unsaved change" />}
                  </p>
                  <p className="text-xs text-[#64748B] mt-0.5">{it.description}</p>
                </div>
                <div className="space-y-1.5">
                  {input(it)}
                  {!isDefault(it) && !Array.isArray(it.default) && (
                    <button type="button" onClick={() => setDraft({ ...draft, [it.key]: it.default })} className="block text-[11px] text-slate-500 hover:text-slate-900 hover:underline">
                      Reset to default ({typeof it.default === 'object' ? 'standard' : String(it.default === '' ? 'empty' : it.default)})
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      ))}
    </div>
  );
};

/* ------------------------------------------------------------------ Health */
const Check = ({ ok, label, detail }) => (
  <li className="flex items-start gap-2 py-2">
    {ok === null || ok === undefined ? <Info className="w-4 h-4 text-[#64748B] mt-0.5" /> : ok ? <CheckCircle2 className="w-4 h-4 text-[#15803D] mt-0.5" /> : <XCircle className="w-4 h-4 text-[#DC2626] mt-0.5" />}
    <div><p className="text-sm text-slate-900">{label}</p>{detail && <p className="text-xs text-[#64748B]">{detail}</p>}</div>
  </li>
);

const HealthTab = ({ flash }) => {
  const [h, setH] = useState(null);
  const load = () => api.superAdmin.getHealth().then((r) => setH(r.data)).catch((e) => flash(false, errText(e, 'Health check failed.')));
  useEffect(() => { load(); }, []);
  if (!h) return <LoadingState message="Running health checks..." />;
  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
      <Panel title="Checks" action={<SecondaryButton size="sm" onClick={load}>Re-run</SecondaryButton>}>
        <ul className="divide-y divide-[#F1F5F9]">
          <Check ok={h.database.ok} label={`Database reachable (${h.database.dialect})`} detail={`${h.database.latency_ms} ms round trip`} />
          <Check ok={h.database.migrations_up_to_date} label="Migrations up to date"
            detail={`current ${h.database.migration_current || 'none (schema created without Alembic)'} · head ${h.database.migration_head}`} />
          <Check ok={h.integrations.supabase_auth} label="Supabase Auth configured" />
          <Check ok={h.integrations.meta_oauth} label="Meta app connected (Integrations tab)" />
          <Check ok={!h.auth.dev_shortcuts_enabled} label="Development shortcuts disabled" detail={`environment: ${h.environment}`} />
          <Check ok={!h.auth.auto_provision || h.auth.allowed_domains.length > 0} label="Sign-up restricted"
            detail={h.auth.auto_provision ? `auto-provision on · domains: ${h.auth.allowed_domains.join(', ') || 'any'}` : 'invite-only'} />
        </ul>
      </Panel>
      <Panel title="Runtime">
        <dl className="grid grid-cols-2 gap-3 text-xs">
          {[['Status', h.status], ['API version', h.version], ['Python', h.python], ['Checked', fmt(h.checked_at)],
            ...Object.entries(h.row_counts).map(([k, v]) => [k.replace('_', ' '), v.toLocaleString()])].map(([k, v]) => (
            <div key={k} className="p-3 rounded-md border border-[#E5E7EB]"><dt className="text-[#64748B] capitalize">{k}</dt><dd className="font-semibold text-slate-900 tabular-nums">{v}</dd></div>
          ))}
        </dl>
      </Panel>
    </div>
  );
};

/* ------------------------------------------------------------------ Audit */
const AuditTab = ({ flash }) => {
  const [filters, setFilters] = useState({ action: '', privileged_only: false, date_from: '', date_to: '' });
  const [page, setPage] = useState(0);
  const [res, setRes] = useState(null);
  const [open, setOpen] = useState(null);
  const limit = 25;
  const run = (p = 0) => {
    const params = { limit, offset: p * limit, privileged_only: filters.privileged_only };
    if (filters.action) params.action = filters.action;
    if (filters.date_from) params.date_from = `${filters.date_from}T00:00:00`;
    if (filters.date_to) params.date_to = `${filters.date_to}T23:59:59`;
    api.superAdmin.searchAudit(params).then((r) => { setRes(r.data); setPage(p); }).catch((e) => flash(false, errText(e, 'Search failed.')));
  };
  useEffect(() => { run(0); }, []);
  return (
    <Panel title="Audit search">
      <form className="flex flex-wrap items-end gap-3 mb-4" onSubmit={(e) => { e.preventDefault(); run(0); }}>
        <FormField label="Action contains"><input className="enterprise-input" placeholder="e.g. offboard, role, leave" value={filters.action} onChange={(e) => setFilters({ ...filters, action: e.target.value })} /></FormField>
        <FormField label="From"><input type="date" className="enterprise-input" value={filters.date_from} onChange={(e) => setFilters({ ...filters, date_from: e.target.value })} /></FormField>
        <FormField label="To"><input type="date" className="enterprise-input" value={filters.date_to} onChange={(e) => setFilters({ ...filters, date_to: e.target.value })} /></FormField>
        <label className="inline-flex items-center gap-2 text-sm text-slate-900 h-[38px]">
          <input type="checkbox" className="accent-brand-700" checked={filters.privileged_only} onChange={(e) => setFilters({ ...filters, privileged_only: e.target.checked })} /> Privileged only
        </label>
        <PrimaryButton type="submit">Search</PrimaryButton>
      </form>
      {!res ? <LoadingState message="Searching..." /> : (
        <>
          <p className="text-xs text-[#64748B] mb-2">{res.total.toLocaleString()} event(s)</p>
          <ul className="divide-y divide-[#F1F5F9] border border-[#E5E7EB] rounded-md">
            {res.items.map((a) => (
              <li key={a.id} className="text-xs">
                <button className="w-full text-left px-3 py-2 flex justify-between gap-3 hover:bg-[#F8FAFC]" onClick={() => setOpen(open === a.id ? null : a.id)}>
                  <span className="min-w-0 truncate"><span className="font-medium text-slate-900">{a.actor_name}</span> <span className="text-[#64748B]">{a.action.replace(/_/g, ' ')} · {a.entity_type}</span></span>
                  <span className="text-[#94A3B8] shrink-0">{fmt(a.created_at)}</span>
                </button>
                {open === a.id && <pre className="px-3 pb-3 text-[11px] text-[#475569] whitespace-pre-wrap break-all">{JSON.stringify(a.metadata, null, 2)}</pre>}
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-2 mt-3">
            <SecondaryButton size="sm" disabled={page === 0} onClick={() => run(page - 1)}>Previous</SecondaryButton>
            <SecondaryButton size="sm" disabled={(page + 1) * limit >= res.total} onClick={() => run(page + 1)}>Next</SecondaryButton>
          </div>
        </>
      )}
    </Panel>
  );
};

/* ------------------------------------------------------------------ Page */
export const SuperAdminConsolePage = () => {
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'overview';
  const [feedback, setFeedback] = useState(null);
  const flash = (ok, text) => setFeedback({ ok, text });
  const Tab = { overview: OverviewTab, admins: AdminsTab, settings: SettingsTab, integrations: MetaAppPanel, health: HealthTab, audit: AuditTab }[tab];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Super Admin Control Center"
        description="Who holds power, how the company is configured, and whether the platform is healthy."
        breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Super Admin' }]}
        actions={
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-xs text-brand-700 bg-brand-50 border border-brand-200 rounded-full px-3 py-1"><ShieldCheck className="w-3.5 h-3.5" /> Every action here is audit-logged</span>
            <Chevron3D variant="mark" className="hidden md:block w-20 h-16 shrink-0" />
          </div>
        }
      />
      {feedback && (
        <div className={`p-3.5 rounded-lg border text-xs flex items-center justify-between gap-3 ${feedback.ok ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]' : 'bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]'}`}>
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} aria-label="Dismiss">✕</button>
        </div>
      )}
      <div className="flex gap-1 border-b border-[#E5E7EB] overflow-x-auto">
        {TABS.map(([key, label]) => (
          <button key={key} onClick={() => { setFeedback(null); setParams(key === 'overview' ? {} : { tab: key }); }}
            className={`px-4 py-2 text-sm -mb-px border-b-2 whitespace-nowrap transition-colors ${tab === key ? 'border-brand-700 text-brand-700 font-medium' : 'border-transparent text-[#64748B] hover:text-slate-900'}`}>
            {label}
          </button>
        ))}
      </div>
      <Tab key={tab} flash={flash} />
    </div>
  );
};

export default SuperAdminConsolePage;
