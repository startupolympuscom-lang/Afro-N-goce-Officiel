import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useFacturingStore } from '../../stores/useFacturingStore';
import { INVOICE_STATUS_LABEL, type FactDocType, type InvoiceStatus } from '../../lib/facturing';

export const inputCls = 'h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-50 disabled:text-slate-500';
export const textareaCls = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10';
export const btnPrimary = 'inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-50';
export const btnSecondary = 'inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 transition hover:bg-slate-50 disabled:opacity-50';
export const btnGhost = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900';
export const cardCls = 'rounded-2xl border border-slate-200 bg-white';

export function Field({ label, htmlFor, hint, children, className = '' }: { label: string; htmlFor?: string; hint?: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-slate-700">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-slate-900/40" onClick={onClose} />
      <div className={`relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'}`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

const TYPE_BADGE: Record<FactDocType, string> = {
  facture: 'bg-blue-50 text-blue-700 ring-blue-200',
  devis: 'bg-violet-50 text-violet-700 ring-violet-200',
  bon_commande: 'bg-amber-50 text-amber-800 ring-amber-200',
  bon_livraison: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
};
const TYPE_SHORT: Record<FactDocType, string> = { facture: 'Facture', devis: 'Devis', bon_commande: 'BC', bon_livraison: 'BL' };
export const TypeBadge = ({ type }: { type: FactDocType }) => (
  <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TYPE_BADGE[type]}`}>{TYPE_SHORT[type]}</span>
);

const STATUS_BADGE: Record<InvoiceStatus, string> = {
  payee: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  partielle: 'bg-amber-50 text-amber-800 ring-amber-200',
  en_retard: 'bg-red-50 text-red-700 ring-red-200',
  a_payer: 'bg-slate-100 text-slate-700 ring-slate-200',
};
export const StatusBadge = ({ status }: { status: InvoiceStatus }) => (
  <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_BADGE[status]}`}>{INVOICE_STATUS_LABEL[status]}</span>
);

export function PageTitle({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** True once the saved data has been loaded; before that, numbers and lists would be computed on empty data. */
export function useFacturingHydrated() {
  const [hydrated, setHydrated] = useState(() => useFacturingStore.persist.hasHydrated());
  useEffect(() => {
    if (hydrated) return;
    const unsubscribe = useFacturingStore.persist.onFinishHydration(() => setHydrated(true));
    if (useFacturingStore.persist.hasHydrated()) setHydrated(true);
    return unsubscribe;
  }, [hydrated]);
  return hydrated;
}
