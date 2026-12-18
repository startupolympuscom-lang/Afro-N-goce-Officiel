import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CheckCircle2, Clock, FileText, Banknote, AlertCircle } from 'lucide-react';
import { getCompany } from '../lib/dispatchCompanies';
import type { PurchaseOrderStatus } from '../lib/purchaseOrderStatus';

const frDate = (d?: string | null) => (d ? new Date(d.length <= 10 ? `${d}T12:00:00` : d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const money = (v: number) => `${v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MAD`;

function StatusRow({ icon, label, ok, okText, waitText }: { icon: React.ReactNode; label: string; ok: boolean; okText: string; waitText: string }) {
  return (
    <div className={`flex items-start gap-3 rounded-xl p-4 ring-1 ${ok ? 'bg-emerald-50 ring-emerald-200' : 'bg-amber-50 ring-amber-200'}`}>
      <span className={`mt-0.5 ${ok ? 'text-emerald-600' : 'text-amber-600'}`}>{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
        <p className={`mt-0.5 flex items-center gap-1.5 text-base font-semibold ${ok ? 'text-emerald-800' : 'text-amber-900'}`}>
          {ok ? <CheckCircle2 className="h-4 w-4" /> : <Clock className="h-4 w-4" />}{ok ? okText : waitText}
        </p>
      </div>
    </div>
  );
}

/** Public page opened from the QR code of a bon de commande: is the invoice received, is it paid? */
export default function BonDeCommandeStatusPage() {
  const { token = '' } = useParams();
  const [data, setData] = useState<PurchaseOrderStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    document.title = 'Suivi du bon de commande';
    fetch(`/api/bon-de-commande/${encodeURIComponent(token)}`, { cache: 'no-store' })
      .then(async (r) => {
        if (!alive) return;
        if (r.ok) setData(await r.json());
        else setError(r.status === 404 || r.status === 400 ? 'Ce bon de commande est introuvable. Vérifiez que vous avez scanné le QR code d’un bon de commande valide.' : 'Le suivi est momentanément indisponible. Réessayez dans un instant.');
      })
      .catch(() => alive && setError('Le suivi est momentanément indisponible. Réessayez dans un instant.'));
    return () => { alive = false; };
  }, [token]);

  const company = data?.company ? getCompany(data.company) : null;

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900">
      <main className="mx-auto max-w-lg">
        <p className="mb-3 text-center text-xs font-medium uppercase tracking-widest text-slate-500">Suivi de bon de commande</p>
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
          {company && <div className="h-1.5" style={{ backgroundColor: company.color }} />}
          <div className="space-y-5 p-5">
            {!data && !error && <p className="py-10 text-center text-sm text-slate-500">Chargement…</p>}
            {error && (
              <div className="flex items-start gap-3 py-6 text-sm text-slate-600"><AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" />{error}</div>
            )}
            {data && (
              <>
                <div>
                  <p className="font-mono text-lg font-bold">{data.number}</p>
                  <p className="text-sm text-slate-500">du {frDate(data.date)}{company ? ` · ${company.legalName}` : ''}</p>
                </div>

                <div className="space-y-3">
                  <StatusRow icon={<FileText className="h-5 w-5" />} label="Facture du fournisseur" ok={data.invoice.received}
                    okText={`Reçue${data.invoice.ref ? ` (n° ${data.invoice.ref})` : ''}${data.invoice.date ? ` le ${frDate(data.invoice.date)}` : ''}`} waitText="Pas encore reçue" />
                  <StatusRow icon={<Banknote className="h-5 w-5" />} label="Règlement" ok={data.paid}
                    okText={`Payée${data.paidAt ? ` le ${frDate(data.paidAt)}` : ''}`} waitText="Non payée" />
                </div>

                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-slate-100 pt-4 text-sm">
                  <dt className="text-slate-500">Fournisseur</dt><dd className="text-right font-medium">{data.supplier || '—'}</dd>
                  {data.deliveryDate && <><dt className="text-slate-500">Livraison souhaitée</dt><dd className="text-right font-medium">{frDate(data.deliveryDate)}</dd></>}
                  <dt className="text-slate-500">Montant</dt><dd className="text-right font-semibold tabular-nums">{money(data.total)}</dd>
                </dl>

                <ul className="divide-y divide-slate-100 rounded-xl ring-1 ring-slate-200 text-sm">
                  {data.lines.map((l, i) => (
                    <li key={i} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <span>{l.kind === 'bouteille' ? 'Bouteille' : 'Recharge gaz'} {l.brand} {l.category}</span>
                      <span className="font-semibold tabular-nums">× {l.quantity.toLocaleString('fr-FR')}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </div>
        {data && <p className="mt-3 text-center text-xs text-slate-500">Statut tenu à jour par l'administration · consulté le {new Date().toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</p>}
      </main>
    </div>
  );
}
