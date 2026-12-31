import React from 'react';
import { Link } from 'react-router-dom';
import { Construction, ArrowLeft } from 'lucide-react';

// Pages still being decided or built. Everyone (every role) sees them blurred behind a notice.
export const WIP_PAGES = {
  '/documents': 'Documents',
  '/departments': 'Departments',
  '/admin/clients': 'Clients & campaigns',
  '/admin/security': 'Security',
  '/hr/payroll': 'Month close',
  '/attendance/register': 'Attendance register',
};

export const wipTitleFor = (pathname) => WIP_PAGES[(pathname || '').replace(/\/+$/, '')] || null;

/** Shows the page blurred and non-interactive, with a "work in progress" card on top. */
export const WorkInProgress = ({ title, children }) => (
  <div className="relative min-h-[70vh]">
    <div className="pointer-events-none select-none blur-[6px] opacity-60 saturate-50" aria-hidden="true" inert="">
      {children}
    </div>
    <div className="absolute inset-0 flex items-start justify-center pt-[12vh] px-4">
      <div role="status" aria-label="Work in progress"
        className="k-rise w-full max-w-md bg-white border border-[#E6EAF0] rounded-2xl shadow-lift p-7 text-center">
        <span className="mx-auto w-12 h-12 rounded-xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center">
          <Construction className="w-6 h-6" aria-hidden="true" />
        </span>
        <h1 className="mt-4 text-lg font-semibold text-slate-900">{title}: work in progress</h1>
        <p className="mt-2 text-sm text-slate-600">
          This page is still being built and its rules aren’t final yet. It will open here as soon as it’s ready.
        </p>
        <Link to="/dashboard"
          className="mt-5 inline-flex items-center gap-2 rounded-lg bg-brand-700 hover:bg-brand-800 text-white text-sm font-medium px-4 h-[38px] focus:outline-none focus:ring-4 focus:ring-brand-200">
          <ArrowLeft className="w-4 h-4" aria-hidden="true" /> Back to dashboard
        </Link>
      </div>
    </div>
  </div>
);

export default WorkInProgress;
