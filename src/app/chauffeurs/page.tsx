import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, LayoutGrid, List, Pencil, Phone, Plus, Search, ShieldAlert, Trash2, Truck, Users, XCircle } from 'lucide-react';
import { useChauffeurStore } from '../../stores/useChauffeurStore';
import { useAuthStore } from '../../stores/useAuthStore';
import { useVehiculeStore } from '../../stores/useVehiculeStore';
import { useDocumentStore } from '../../stores/useDocumentStore';
import { useCarburantStore } from '../../stores/useCarburantStore';
import { useMissionStore } from '../../stores/useMissionStore';
import { useInfractionStore } from '../../stores/useInfractionStore';
import type { Chauffeur, ChauffeurStatus } from '../../types';
import { formatMAD } from '../../lib/formatters';
import { monthLabel } from '../../lib/fleetReports';
import { FT } from '../../components/fleet/FleetTable';
import { ChauffeurDetailsModal } from './ChauffeurDetailsModal';
import { ChauffeurFormModal } from './ChauffeurFormModal';
import { alertText, assignedVehicle, driverActivity, driverAlerts, initials, seniority, thisMonth, type DocAlert } from './driverInfo';

const STATUS: Record<ChauffeurStatus, { label: string; cls: string; Icon: React.ComponentType<{ className?: string }> }> = {
  actif: { label: 'Actif', cls: 'bg-success/10 text-success border-success/20', Icon: CheckCircle2 },
  conge: { label: 'En congé', cls: 'bg-warning/10 text-warning border-warning/20', Icon: Clock },
  suspendu: { label: 'Suspendu', cls: 'bg-danger/10 text-danger border-danger/20', Icon: XCircle },
};
type Sort = 'nom' | 'alertes' | 'score' | 'anciennete' | 'activite';
const SORTS: { id: Sort; label: string }[] = [
  { id: 'nom', label: 'Nom' }, { id: 'alertes', label: 'Documents à renouveler' }, { id: 'activite', label: 'Missions du mois' },
  { id: 'score', label: 'Score' }, { id: 'anciennete', label: 'Ancienneté' },
];

const StatusBadge = ({ status }: { status: ChauffeurStatus }) => {
  const s = STATUS[status] || STATUS.actif;
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold ${s.cls}`}><s.Icon className="h-3.5 w-3.5" />{s.label}</span>;
};
const AlertBadge = ({ a }: { a: DocAlert }) => (
  <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${a.days < 0 ? 'bg-danger/10 text-danger' : 'bg-warning/10 text-warning'}`}>
    <AlertTriangle className="h-3 w-3" />{alertText(a)}
  </span>
);
const scoreTone = (s: number) => (s >= 70 ? 'text-success' : s >= 40 ? 'text-warning' : 'text-danger');

export default function ChauffeursPage() {
  const { chauffeurs, deleteChauffeur } = useChauffeurStore();
  const vehicules = useVehiculeStore((s) => s.vehicules);
  const documents = useDocumentStore((s) => s.documents);
  const tickets = useCarburantStore((s) => s.tickets);
  const missions = useMissionStore((s) => s.missions);
  const infractions = useInfractionStore((s) => s.infractions);
  const user = useAuthStore((s) => s.user);
  const canManage = user?.role === 'super_admin' || user?.role === 'admin';

  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ChauffeurStatus | ''>('');
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  const [sort, setSort] = useState<Sort>('nom');
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Chauffeur | 'new' | null>(null);

  const month = thisMonth();
  const rows = useMemo(() => chauffeurs.map((c) => ({
    c,
    vehicule: assignedVehicle(c, vehicules),
    alerts: driverAlerts(c, documents),
    act: driverActivity(c.id, month, tickets, missions, infractions),
  })), [chauffeurs, vehicules, documents, tickets, missions, infractions, month]);

  const stats = useMemo(() => ({
    total: chauffeurs.length,
    actifs: chauffeurs.filter((c) => c.status === 'actif').length,
    conge: chauffeurs.filter((c) => c.status === 'conge').length,
    suspendus: chauffeurs.filter((c) => c.status === 'suspendu').length,
    alerts: rows.filter((r) => r.alerts.length).length,
    expired: rows.filter((r) => r.alerts.some((a) => a.days < 0)).length,
    missions: rows.reduce((s, r) => s + r.act.done, 0),
    km: rows.reduce((s, r) => s + r.act.km, 0),
    infractions: rows.reduce((s, r) => s + r.act.infractions, 0),
    amendes: rows.reduce((s, r) => s + r.act.amendes, 0),
  }), [chauffeurs, rows]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => !status || r.c.status === status)
      .filter((r) => !onlyAlerts || r.alerts.length)
      .filter((r) => !q || `${r.c.prenom} ${r.c.nom} ${r.c.nom} ${r.c.prenom} ${r.c.cin} ${r.c.telephone} ${r.vehicule?.immatriculation || ''}`.toLowerCase().includes(q))
      .sort((a, b) => {
        switch (sort) {
          case 'alertes': return (a.alerts[0]?.days ?? 9999) - (b.alerts[0]?.days ?? 9999);
          case 'score': return b.c.score - a.c.score;
          case 'anciennete': return (a.c.dateEmbauche || '').localeCompare(b.c.dateEmbauche || '');
          case 'activite': return b.act.done - a.act.done || b.act.km - a.act.km;
          default: return `${a.c.nom} ${a.c.prenom}`.localeCompare(`${b.c.nom} ${b.c.prenom}`, 'fr');
        }
      });
  }, [rows, search, status, onlyAlerts, sort]);

  const remove = (c: Chauffeur) => {
    if (!canManage || !window.confirm(`Supprimer ${c.prenom} ${c.nom} ?`)) return;
    deleteChauffeur(c.id);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="flex items-center gap-3 text-2xl font-bold text-text-primary">Chauffeurs <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-sm font-semibold text-primary">{chauffeurs.length}</span></h1>
          <p className="mt-1 text-text-secondary">Équipe, documents à renouveler et activité du mois ({monthLabel(month).toLowerCase()}).</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-border bg-surface p-1" role="group" aria-label="Affichage">
            <button type="button" onClick={() => setView('cards')} aria-pressed={view === 'cards'} aria-label="Cartes" className={`rounded-md p-2 ${view === 'cards' ? 'bg-primary/10 text-primary' : 'text-text-muted hover:text-text-primary'}`}><LayoutGrid className="h-4 w-4" /></button>
            <button type="button" onClick={() => setView('table')} aria-pressed={view === 'table'} aria-label="Tableau" className={`rounded-md p-2 ${view === 'table' ? 'bg-primary/10 text-primary' : 'text-text-muted hover:text-text-primary'}`}><List className="h-4 w-4" /></button>
          </div>
          {canManage && (
            <button type="button" onClick={() => setEditing('new')} className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-white hover:bg-primary-hover">
              <Plus className="h-4 w-4" /> Ajouter un chauffeur
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-text-muted"><Users className="h-4 w-4" /> Effectif</div>
          <div className="mt-1 text-xl font-bold text-text-primary">{stats.total}</div>
          <div className="text-xs text-text-secondary">{stats.actifs} actif(s) · {stats.conge} en congé{stats.suspendus ? ` · ${stats.suspendus} suspendu(s)` : ''}</div>
        </div>
        <button type="button" onClick={() => setOnlyAlerts(!onlyAlerts)} aria-pressed={onlyAlerts}
          className={`rounded-xl border bg-surface p-4 text-left shadow-sm transition-colors ${onlyAlerts ? 'border-primary ring-1 ring-primary/30' : 'border-border hover:border-primary/40'}`}>
          <div className="flex items-center gap-2 text-xs font-medium text-text-muted"><ShieldAlert className="h-4 w-4" /> Documents à renouveler</div>
          <div className={`mt-1 text-xl font-bold ${stats.alerts ? 'text-warning' : 'text-text-primary'}`}>{stats.alerts}</div>
          <div className="text-xs text-text-secondary">{stats.expired ? `${stats.expired} chauffeur(s) avec un document expiré` : 'Expirés ou sous 30 jours'}</div>
        </button>
        <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-text-muted"><Truck className="h-4 w-4" /> Missions du mois</div>
          <div className="mt-1 text-xl font-bold text-text-primary">{stats.missions}</div>
          <div className="text-xs text-text-secondary">{new Intl.NumberFormat('fr-FR').format(stats.km)} km parcourus</div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-medium text-text-muted"><AlertTriangle className="h-4 w-4" /> Infractions du mois</div>
          <div className="mt-1 text-xl font-bold text-text-primary">{stats.infractions}</div>
          <div className="text-xs text-text-secondary">{stats.amendes ? `${formatMAD(stats.amendes)} d'amendes` : 'Aucune amende'}</div>
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3 shadow-sm lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom, CIN, téléphone, véhicule…" aria-label="Rechercher un chauffeur"
            className="h-10 w-full rounded-lg border border-border bg-surface pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex gap-1 overflow-x-auto" role="group" aria-label="Statut">
            {([['', 'Tous'], ['actif', 'Actifs'], ['conge', 'En congé'], ['suspendu', 'Suspendus']] as [ChauffeurStatus | '', string][]).map(([id, label]) => (
              <button key={id || 'all'} type="button" onClick={() => setStatus(id)} aria-pressed={status === id}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${status === id ? 'bg-primary text-white' : 'text-text-secondary hover:bg-surface-2'}`}>{label}</button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-text-secondary">
            <input type="checkbox" checked={onlyAlerts} onChange={(e) => setOnlyAlerts(e.target.checked)} className="h-4 w-4 rounded border-border" />
            À renouveler
          </label>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Trier par" className="h-10 rounded-lg border border-border bg-surface px-3 text-sm outline-none focus:border-primary">
            {SORTS.map((s) => <option key={s.id} value={s.id}>Trier : {s.label}</option>)}
          </select>
        </div>
      </div>

      {shown.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center text-sm text-text-muted">
          {chauffeurs.length ? 'Aucun chauffeur ne correspond à ces filtres.' : 'Aucun chauffeur pour l’instant.'}
        </div>
      ) : view === 'cards' ? (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3" aria-label="Chauffeurs">
          {shown.map(({ c, vehicule, alerts, act }) => (
            <li key={c.id} className="flex flex-col rounded-xl border border-border bg-surface shadow-sm">
              <button type="button" onClick={() => setDetailsId(c.id)} className="flex items-start gap-3 p-4 text-left">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-base font-bold text-primary">{initials(c)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold text-text-primary">{c.prenom} {c.nom}</span>
                  <span className="block text-xs text-text-muted">CIN {c.cin} · Permis {c.categoriePermis}{c.dateEmbauche ? ` · ${seniority(c.dateEmbauche)}` : ''}</span>
                  <span className="mt-1.5 flex flex-wrap items-center gap-1.5"><StatusBadge status={c.status} /></span>
                </span>
                <span className="text-right">
                  <span className={`block text-lg font-bold tabular-nums ${scoreTone(c.score)}`}>{c.score}</span>
                  <span className="block text-[10px] uppercase tracking-wide text-text-muted">score</span>
                </span>
              </button>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-border px-4 py-3 text-sm">
                <div><dt className="text-xs text-text-muted">Véhicule</dt><dd className="font-medium text-text-primary">{vehicule ? vehicule.immatriculation : <span className="text-text-muted">Non assigné</span>}</dd></div>
                <div><dt className="text-xs text-text-muted">Téléphone</dt><dd><a href={`tel:${c.telephone.replace(/\s/g, '')}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline"><Phone className="h-3.5 w-3.5" />{c.telephone}</a></dd></div>
                <div className="col-span-2"><dt className="text-xs text-text-muted">Ce mois-ci</dt><dd className="text-text-primary">{act.done}/{act.missions} mission(s) · {new Intl.NumberFormat('fr-FR').format(act.km)} km · {act.pleins} plein(s){act.infractions ? <span className="text-danger"> · {act.infractions} infraction(s)</span> : ''}</dd></div>
              </dl>
              {alerts.length > 0 && <div className="flex flex-wrap gap-1.5 border-t border-border px-4 py-3">{alerts.map((a) => <AlertBadge key={`${a.label}${a.date}`} a={a} />)}</div>}
              <div className="mt-auto flex items-center justify-end gap-1 border-t border-border px-3 py-2">
                <button type="button" onClick={() => setDetailsId(c.id)} className="rounded-lg px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/10">Détails</button>
                {canManage && <button type="button" onClick={() => setEditing(c)} aria-label={`Modifier ${c.prenom} ${c.nom}`} className="rounded-lg p-2 text-text-muted hover:bg-surface-2 hover:text-text-primary"><Pencil className="h-4 w-4" /></button>}
                {canManage && <button type="button" onClick={() => remove(c)} aria-label={`Supprimer ${c.prenom} ${c.nom}`} className="rounded-lg p-2 text-text-muted hover:bg-danger/10 hover:text-danger"><Trash2 className="h-4 w-4" /></button>}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className={FT.wrap}>
          <table className={FT.table}>
            <thead className={FT.head}>
              <tr>
                <th className={FT.th}>Chauffeur</th>
                <th className={`${FT.th} hidden md:table-cell`}>Statut</th>
                <th className={`${FT.th} hidden sm:table-cell`}>Véhicule</th>
                <th className={`${FT.th} hidden xl:table-cell`}>Documents</th>
                <th className={`${FT.th} hidden lg:table-cell text-right`}>Ce mois-ci</th>
                <th className={`${FT.th} text-right`}>Score</th>
                {canManage && <th className={`${FT.th} text-right`}><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody className={FT.body}>
              {shown.map(({ c, vehicule, alerts, act }) => (
                <tr key={c.id} className={`${FT.row} cursor-pointer`} onClick={() => setDetailsId(c.id)}>
                  <td className={FT.td}>
                    <div className="flex items-center gap-3">
                      <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-sm font-bold text-primary sm:flex">{initials(c)}</span>
                      <div className="min-w-0">
                        <div className="font-bold text-text-primary">{c.prenom} {c.nom}</div>
                        <div className="text-xs text-text-muted">{c.telephone}</div>
                        {alerts.length > 0 && <div className="mt-1 xl:hidden"><AlertBadge a={alerts[0]} /></div>}
                      </div>
                    </div>
                  </td>
                  <td className={`${FT.td} hidden md:table-cell`}><StatusBadge status={c.status} /></td>
                  <td className={`${FT.td} hidden whitespace-nowrap sm:table-cell`}>{vehicule?.immatriculation || <span className="text-text-muted">—</span>}</td>
                  <td className={`${FT.td} hidden xl:table-cell`}>{alerts.length ? <div className="flex flex-col items-start gap-1">{alerts.map((a) => <AlertBadge key={`${a.label}${a.date}`} a={a} />)}</div> : <span className="text-xs text-success">À jour</span>}</td>
                  <td className={`${FT.td} hidden text-right lg:table-cell`}><span className="whitespace-nowrap">{act.done}/{act.missions} mission(s)</span><span className="block text-xs text-text-muted">{new Intl.NumberFormat('fr-FR').format(act.km)} km · {act.infractions} infraction(s)</span></td>
                  <td className={`${FT.td} text-right font-bold tabular-nums ${scoreTone(c.score)}`}>{c.score}</td>
                  {canManage && (
                    <td className={`${FT.td} text-right`} onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => setEditing(c)} aria-label={`Modifier ${c.prenom} ${c.nom}`} className="rounded-lg p-1.5 text-text-muted hover:bg-surface-2 hover:text-text-primary"><Pencil className="h-4 w-4" /></button>
                        <button type="button" onClick={() => remove(c)} aria-label={`Supprimer ${c.prenom} ${c.nom}`} className="rounded-lg p-1.5 text-text-muted hover:bg-danger/10 hover:text-danger"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {detailsId && (
        <ChauffeurDetailsModal chauffeurId={detailsId} onClose={() => setDetailsId(null)}
          onEdit={canManage ? () => { const c = chauffeurs.find((x) => x.id === detailsId); setDetailsId(null); if (c) setEditing(c); } : undefined} />
      )}
      {editing && <ChauffeurFormModal chauffeur={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
