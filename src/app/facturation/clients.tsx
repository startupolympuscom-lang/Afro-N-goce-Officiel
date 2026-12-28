import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useFacturingStore } from '../../stores/useFacturingStore';
import { docTotals, formatDH, type FactClient } from '../../lib/facturing';
import { usePageMeta } from '../../lib/seo';
import { ClientModal } from './forms';
import { PageTitle, btnPrimary, cardCls, inputCls } from './ui';

export default function FacturingClientsPage() {
  usePageMeta({ title: 'Clients | Afro Facturing' });
  const { clients, documents, deleteClient } = useFacturingStore();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<FactClient | 'new' | null>(null);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients
      .filter((c) => !q || `${c.name} ${c.city} ${c.ice} ${c.contact} ${c.phone}`.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
      .map((c) => {
        const factures = documents.filter((d) => d.clientId === c.id && d.type === 'facture');
        return { c, docs: documents.filter((d) => d.clientId === c.id).length, billed: factures.reduce((s, d) => s + docTotals(d).ttc, 0), open: factures.reduce((s, d) => s + Math.max(0, docTotals(d).balance), 0) };
      });
  }, [clients, documents, search]);

  const remove = (c: FactClient) => {
    const used = documents.some((d) => d.clientId === c.id);
    if (!window.confirm(`Supprimer le client ${c.name} ?${used ? '\nSes documents existants gardent ses informations.' : ''}`)) return;
    deleteClient(c.id);
    toast.success('Client supprimé');
  };

  return (
    <div>
      <PageTitle title="Clients" subtitle="Choisis en un clic au moment de créer un document." actions={<button type="button" className={btnPrimary} onClick={() => setEditing('new')}><Plus className="h-4 w-4" /> Nouveau client</button>} />
      <div className="relative mb-4 max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom, ville, ICE, téléphone…" aria-label="Rechercher un client" className={`${inputCls} pl-9`} />
      </div>
      {rows.length === 0 ? (
        <div className={`${cardCls} p-10 text-center text-sm text-slate-500`}>
          {clients.length ? 'Aucun client ne correspond.' : 'Aucun client pour l’instant. Ajoutez vos clients avec leur adresse et leur ICE : ils seront repris sur chaque document.'}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-label="Clients">
          {rows.map(({ c, docs, billed, open }) => (
            <li key={c.id} className={`${cardCls} flex flex-col p-4`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-semibold text-slate-900">{c.name}</h2>
                  <p className="truncate text-sm text-slate-500">{[c.address, c.city].filter(Boolean).join(', ') || 'Adresse non renseignée'}</p>
                </div>
                <div className="flex shrink-0">
                  <button type="button" onClick={() => setEditing(c)} aria-label={`Modifier ${c.name}`} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"><Pencil className="h-4 w-4" /></button>
                  <button type="button" onClick={() => remove(c)} aria-label={`Supprimer ${c.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                <dt className="text-slate-500">ICE</dt><dd className={`text-right ${c.ice ? 'text-slate-900' : 'text-amber-700'}`}>{c.ice || 'Non renseigné'}</dd>
                {c.phone && <><dt className="text-slate-500">Téléphone</dt><dd className="text-right text-slate-900">{c.phone}</dd></>}
                <dt className="text-slate-500">Facturé</dt><dd className="text-right tabular-nums text-slate-900">{formatDH(billed)}</dd>
                {open > 0 && <><dt className="text-slate-500">Reste à payer</dt><dd className="text-right font-medium tabular-nums text-red-700">{formatDH(open)}</dd></>}
              </dl>
              <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-sm">
                <span className="text-slate-500">{docs} document{docs > 1 ? 's' : ''}</span>
                <Link to={`/facturation/nouveau?type=facture&client=${c.id}`} className="font-medium text-orange-700 hover:underline">Nouvelle facture</Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && <ClientModal client={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
