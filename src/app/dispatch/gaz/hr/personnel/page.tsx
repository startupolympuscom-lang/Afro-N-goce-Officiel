import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Clock, Plus, Search } from 'lucide-react';
import { useDispatchGazStore } from '../../../../../stores/useDispatchGazStore';
import { DISPATCH_COMPANIES, getCompany, type CompanyId } from '../../../../../lib/dispatchCompanies';
import {
  RECORD_LABEL, buildDirectory, currentMonth, presenceDays, recordsOf, summarize, undeclaredLateArrivals, type PersonEntry,
} from '../../../../../lib/personnel';
import { Card, EmptyState, PageHeader, Segmented, Stat, buttonGhost, buttonPrimary, inputClass } from '../../../../../components/dispatch/DispatchUI';
import { PersonFormModal, useHrRights } from './forms';

type KindFilter = 'all' | 'driver' | 'convoyeur' | 'staff';
const initials = (p: PersonEntry) => `${p.prenom[0] || ''}${p.nom[0] || ''}`.toUpperCase() || '?';
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' });

export default function PersonnelDirectoryPage() {
  const { drivers, convoyeurs, staff, personnelExtras, personnelRecords, pointages, hrStartTime, setHrStartTime } = useDispatchGazStore();
  const { canEdit } = useHrRights();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<KindFilter>('all');
  const [company, setCompany] = useState<CompanyId | ''>('');
  const [status, setStatus] = useState<'actif' | 'inactif' | ''>('actif');
  const [adding, setAdding] = useState(false);
  const month = currentMonth();
  const start = hrStartTime || '08:00';

  const people = useMemo(() => buildDirectory({ drivers, convoyeurs, staff: staff || [], extras: personnelExtras || [] }), [drivers, convoyeurs, staff, personnelExtras]);
  const rows = useMemo(() => people.map((p) => {
    const records = recordsOf(p, personnelRecords || []);
    return {
      p, records, sum: summarize(records, month),
      presence: presenceDays(p, pointages, month),
      toCheck: undeclaredLateArrivals(p, pointages, records, start, `${month}-01`).length,
    };
  }), [people, personnelRecords, pointages, month, start]);

  const active = rows.filter((r) => r.p.status === 'actif');
  const totals = {
    retards: rows.reduce((n, r) => n + r.sum.month.retard, 0),
    toCheck: rows.reduce((n, r) => n + r.toCheck, 0),
    comportement: rows.reduce((n, r) => n + r.sum.month.comportement + r.sum.month.avertissement, 0),
    absences: rows.reduce((n, r) => n + r.sum.month.absence, 0),
  };

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter((r) => kind === 'all' || r.p.kind === kind)
      .filter((r) => !company || r.p.company === company)
      .filter((r) => !status || r.p.status === status)
      .filter((r) => !q || `${r.p.fullName} ${r.p.nom} ${r.p.prenom} ${r.p.fonction} ${r.p.phone} ${r.p.cin}`.toLowerCase().includes(q));
  }, [rows, kind, company, status, search]);

  const count = (k: KindFilter) => active.filter((r) => k === 'all' || r.p.kind === k).length;
  const open = (p: PersonEntry) => navigate(`/dispatch/gaz/hr/personnel/${p.key}`);

  return (
    <div className="space-y-6">
      <Link to="/dispatch/gaz/hr" className={`${buttonGhost} -ml-3`}><ArrowLeft className="h-4 w-4" /> Ressources humaines</Link>
      <PageHeader title="Répertoire du personnel" subtitle="Chauffeurs, convoyeurs et personnel : fiches, déclarations (retards, absences, comportement…) et historique."
        actions={canEdit ? <button type="button" className={buttonPrimary} onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Ajouter un membre</button> : undefined} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Effectif actif" value={active.length} sub={`${count('driver')} chauffeur(s) · ${count('convoyeur')} convoyeur(s) · ${count('staff')} autre(s)`} />
        <Stat label="Retards ce mois" value={totals.retards} tone={totals.toCheck ? 'warning' : undefined} sub={totals.toCheck ? `${totals.toCheck} pointage(s) après ${start} à vérifier` : `Arrivée prévue : ${start}`} />
        <Stat label="Comportements et avertissements" value={totals.comportement} tone={totals.comportement ? 'critical' : undefined} sub="ce mois-ci" />
        <Stat label="Absences ce mois" value={totals.absences} />
      </div>

      <Card bodyClass="space-y-3 p-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Nom, fonction, téléphone, CIN…" aria-label="Rechercher une personne" className={`${inputClass} w-full pl-9`} />
          </div>
          <div className="shrink-0">
            <Segmented<KindFilter> label="Fonction" value={kind} onChange={setKind} options={[
              { id: 'all', label: 'Tous' }, { id: 'driver', label: 'Chauffeurs' }, { id: 'convoyeur', label: 'Convoyeurs' }, { id: 'staff', label: 'Autres' },
            ]} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={company} onChange={(e) => setCompany(e.target.value as CompanyId | '')} aria-label="Société" className={`${inputClass} w-auto`}>
            <option value="">Toutes les sociétés</option>
            {DISPATCH_COMPANIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value as 'actif' | 'inactif' | '')} aria-label="Statut" className={`${inputClass} w-auto`}>
            <option value="actif">Actifs</option><option value="inactif">Inactifs</option><option value="">Tous les statuts</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-600 sm:ml-auto" title="Les pointages après cette heure sont proposés comme retards">
            <Clock className="h-4 w-4 text-slate-400" />
            <span className="whitespace-nowrap">Arrivée prévue</span>
            <input type="time" value={start} disabled={!canEdit} onChange={(e) => e.target.value && setHrStartTime(e.target.value)} aria-label="Heure d'arrivée prévue" className={`${inputClass} w-28`} />
          </label>
        </div>
      </Card>

      <Card bodyClass="p-0">
        {shown.length === 0 ? (
          <EmptyState>{people.length ? 'Personne ne correspond à ces filtres.' : 'Aucun membre du personnel pour l’instant.'}</EmptyState>
        ) : (
          <>
            <table className="hidden w-full text-left text-sm md:table">
              <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Personne</th>
                  <th className="hidden px-4 py-3 lg:table-cell">Téléphone</th>
                  <th className="px-4 py-3 text-right">Présence (mois)</th>
                  <th className="px-4 py-3 text-right">Retards (mois)</th>
                  <th className="px-4 py-3 text-right">Incidents (mois)</th>
                  <th className="hidden px-4 py-3 xl:table-cell">Dernière déclaration</th>
                  <th className="w-10 px-2 py-3"><span className="sr-only">Ouvrir</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.map(({ p, sum, presence, toCheck }) => (
                  <tr key={p.key} onClick={() => open(p)} className="cursor-pointer hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-700">{initials(p)}</span>
                        <div className="min-w-0">
                          <Link to={`/dispatch/gaz/hr/personnel/${p.key}`} onClick={(e) => e.stopPropagation()} className="font-semibold text-slate-900 hover:underline">{p.fullName}</Link>
                          <div className="text-xs text-slate-500">{p.fonction}{p.company ? ` · ${getCompany(p.company).short}` : ''}{p.status === 'inactif' ? ' · inactif' : ''}</div>
                        </div>
                      </div>
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-slate-600 lg:table-cell">{p.phone || '—'}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-700">{p.kind === 'staff' ? '—' : `${presence} j`}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className={sum.month.retard ? 'font-semibold text-amber-700' : 'text-slate-700'}>{sum.month.retard}</span>
                      {toCheck > 0 && <span className="ml-1 rounded-full bg-amber-100 px-1.5 text-[11px] font-semibold text-amber-800" title="Pointages après l'heure prévue, non déclarés">+{toCheck} à vérifier</span>}
                    </td>
                    <td className={`px-4 py-3 text-right tabular-nums ${sum.incidentsMonth - sum.month.retard > 0 ? 'font-semibold text-red-700' : 'text-slate-700'}`}>{sum.incidentsMonth - sum.month.retard}</td>
                    <td className="hidden px-4 py-3 text-slate-600 xl:table-cell">{sum.last ? `${RECORD_LABEL[sum.last.type]} · ${day(sum.last.date)}` : '—'}</td>
                    <td className="px-2 py-3 text-slate-300"><ChevronRight className="h-4 w-4" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-slate-100 md:hidden" aria-label="Personnel">
              {shown.map(({ p, sum, presence, toCheck }) => (
                <li key={p.key}>
                  <Link to={`/dispatch/gaz/hr/personnel/${p.key}`} className="flex items-center gap-3 px-4 py-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-blue-700">{initials(p)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-slate-900">{p.fullName}</span>
                      <span className="block text-xs text-slate-500">{p.fonction}{p.company ? ` · ${getCompany(p.company).short}` : ''}</span>
                      <span className="mt-0.5 block text-xs text-slate-600">
                        {p.kind !== 'staff' ? `${presence} j présent · ` : ''}{sum.month.retard} retard(s){toCheck ? ` (+${toCheck} à vérifier)` : ''} · {sum.incidentsMonth - sum.month.retard} incident(s)
                      </span>
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-slate-300" />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      {adding && <PersonFormModal onClose={() => setAdding(false)} onSaved={(key) => navigate(`/dispatch/gaz/hr/personnel/${key}`)} />}
    </div>
  );
}
