import React, { useEffect, useState } from 'react';
import { api } from '../../services/api';
import PrimaryButton from '../../components/ui/PrimaryButton';
import SecondaryButton from '../../components/ui/SecondaryButton';
import ConfirmationDialog from '../../components/ui/ConfirmationDialog';
import LoadingState from '../../components/ui/LoadingState';
import { Copy, ExternalLink, Instagram, KeyRound, Link2, Check } from 'lucide-react';
import { redirectUriFor } from './superAdminModel';

const errText = (err, fb) => err?.response?.data?.detail || fb;
const input = 'w-full rounded-lg border border-[#D9DEE7] bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500';

const CopyField = ({ label, value }) => {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked */ }
  };
  return (
    <div>
      <span className="block text-xs font-medium text-slate-700 mb-1">{label}</span>
      <div className="flex gap-2">
        <code className="flex-1 min-w-0 truncate rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] px-3 py-2 text-xs text-slate-700" title={value}>{value || 'Enter the public address first'}</code>
        <SecondaryButton size="sm" onClick={copy} disabled={!value} aria-label={`Copy ${label}`}>
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
        </SecondaryButton>
      </div>
    </div>
  );
};

const Step = ({ n, title, children }) => (
  <li className="flex gap-3">
    <span className="shrink-0 w-6 h-6 rounded-full bg-brand-50 text-brand-700 text-xs font-semibold flex items-center justify-center">{n}</span>
    <div className="min-w-0 text-[13px] text-slate-600 leading-relaxed">
      <p className="font-medium text-slate-900">{title}</p>
      {children}
    </div>
  </li>
);

/** Super admin: connect the company's Meta (Instagram) app. The secret is write-only. */
export const MetaAppPanel = ({ flash }) => {
  const [cfg, setCfg] = useState(null);
  const [form, setForm] = useState({ app_id: '', app_secret: '', public_base_url: '', api_version: 'v23.0' });
  const [saving, setSaving] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const apply = (c) => {
    setCfg(c);
    setForm({ app_id: c.app_id || '', app_secret: '', public_base_url: c.public_base_url || '', api_version: c.api_version || 'v23.0' });
  };
  useEffect(() => {
    api.superAdmin.getMetaApp().then((r) => apply(r.data)).catch((e) => flash(false, errText(e, 'Could not load the Meta app settings.')));
  }, []);

  if (!cfg) return <LoadingState message="Loading Meta app..." />;
  const live = cfg.mode === 'live';
  const redirect = redirectUriFor(form.public_base_url);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await api.superAdmin.saveMetaApp(form);
      apply(r.data);
      flash(true, 'Meta app saved. Instagram connections now go to Meta.');
    } catch (err) {
      flash(false, errText(err, 'Could not save the Meta app.'));
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    setConfirmRemove(false);
    try {
      apply((await api.superAdmin.removeMetaApp()).data);
      flash(true, 'Meta app removed. Instagram connections are simulated again.');
    } catch (err) {
      flash(false, errText(err, 'Could not remove the Meta app.'));
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-5 gap-6 items-start">
      <section className="xl:col-span-3 bg-white border border-[#E6EAF0] rounded-xl shadow-soft p-5 space-y-5">
        <header className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center"><Instagram className="w-5 h-5" /></span>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Meta app (Instagram)</h2>
              <p className="text-xs text-slate-500">Lets employees connect Instagram accounts and publish approved posts.</p>
            </div>
          </div>
          <span data-testid="meta-mode" className={`shrink-0 text-xs font-medium rounded-full px-2.5 py-1 border ${live ? 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
            {live ? 'Live' : 'Simulation'}
          </span>
        </header>

        {!live && (
          <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
            No Meta app yet: connecting an account and publishing are simulated, nothing reaches Instagram.
          </p>
        )}
        {cfg.source === 'environment' && (
          <p className="text-xs text-slate-600 bg-[#F8FAFC] border border-[#E5E7EB] rounded-lg p-3">Using the app from the server settings (.env). Saving here overrides it.</p>
        )}

        <form onSubmit={save} className="space-y-4" aria-label="Meta app">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1">Instagram App ID</span>
              <input className={input} inputMode="numeric" value={form.app_id} onChange={set('app_id')} placeholder="e.g. 1234567890123456" required />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-slate-700 mb-1">Instagram App Secret</span>
              <input className={input} type="password" autoComplete="off" value={form.app_secret} onChange={set('app_secret')}
                placeholder={cfg.secret_saved ? `Saved ${cfg.secret_hint} · leave empty to keep` : 'Paste the app secret'} required={!cfg.secret_saved} />
            </label>
          </div>
          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1">Public address of this server (https)</span>
            <input className={input} value={form.public_base_url} onChange={set('public_base_url')} placeholder="https://abc123.ngrok-free.app" required />
            <span className="block text-[11px] text-slate-500 mt-1">Instagram sends people back here after they allow access. On this PC, use the ngrok address (step 3).</span>
          </label>
          <CopyField label="Redirect URI (paste into the Meta app)" value={redirect} />
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <PrimaryButton type="submit" icon={KeyRound} disabled={saving}>{saving ? 'Saving...' : 'Save Meta app'}</PrimaryButton>
            {cfg.source === 'control_panel' && <SecondaryButton onClick={() => setConfirmRemove(true)}>Remove</SecondaryButton>}
            {cfg.updated_at && <span className="text-[11px] text-slate-500">Last saved {new Date(cfg.updated_at).toLocaleString()}{cfg.updated_by ? ` by ${cfg.updated_by}` : ''}</span>}
          </div>
        </form>
      </section>

      <section className="xl:col-span-2 bg-white border border-[#E6EAF0] rounded-xl shadow-soft p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2"><Link2 className="w-4 h-4 text-brand-700" /> Set up in 6 steps</h2>
        <ol className="space-y-4">
          <Step n={1} title="Create the app">
            On <a className="text-brand-700 underline inline-flex items-center gap-0.5" href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">Meta for Developers <ExternalLink className="w-3 h-3" /></a>,
            Create app → use case <em>Manage messaging &amp; content on Instagram</em> → type Business.
          </Step>
          <Step n={2} title="Copy the Instagram keys">
            In the app: Instagram → <em>API setup with Instagram business login</em>. Copy the <strong>Instagram app ID</strong> and <strong>Instagram app secret</strong> (not the Facebook App ID) into the form.
          </Step>
          <Step n={3} title="Open a public https address">
            In a terminal on this PC run <code className="px-1 rounded bg-[#F1F5F9]">ngrok http 8000</code> and paste the <em>https://…ngrok-free.app</em> address above. Save.
          </Step>
          <Step n={4} title="Register the Redirect URI">
            Back in Meta: <em>Set up Instagram business login</em> → Business login settings → OAuth redirect URIs → paste the Redirect URI from the form → Save.
          </Step>
          <Step n={5} title="Add yourself as a tester">
            App roles → Roles → Add people → <em>Instagram Tester</em> → your Instagram username. Then on Instagram accept it: Settings → Website permissions → Apps and websites → Tester invites.
            The account must be <strong>Professional</strong> (Business or Creator).
          </Step>
          <Step n={6} title="Connect and publish">
            My accounts → Add account (exact username) → Connect → allow on Instagram. Create a post with a <strong>JPEG</strong> image (or MP4 Reel), approve it, then Publish now.
          </Step>
        </ol>
        <p className="mt-4 text-[11px] text-slate-500">While the app stays in Development mode only testers can connect. Free ngrok addresses change on restart: update the address here and in Meta when that happens.</p>
      </section>

      <ConfirmationDialog
        isOpen={confirmRemove}
        title="Remove the Meta app?"
        message="Connected accounts keep their tokens, but new connections and publishing go back to simulation."
        confirmText="Remove"
        danger
        onConfirm={remove}
        onClose={() => setConfirmRemove(false)}
      />
    </div>
  );
};

export default MetaAppPanel;
