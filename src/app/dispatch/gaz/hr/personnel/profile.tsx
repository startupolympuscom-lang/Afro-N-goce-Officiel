import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Clock, Download, Pencil, Phone, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useDispatchGazStore, type PersonnelRecordType } from '../../../../../stores/useDispatchGazStore';
import { useChauffeurStore } from '../../../../../stores/useChauffeurStore';
import { useVehiculeStore } from '../../../../../stores/useVehiculeStore';
import { useMissionStore } from '../../../../../stores/useMissionStore';
import { useCarburantStore } from '../../../../../stores/useCarburantStore';
import { useInfractionStore } from '../../../../../stores/useInfractionStore';
import { getCompany } from '../../../../../lib/dispatchCompanies';
import {
  RECORD_LABEL, RECORD_TYPES, buildDirectory, convoyeurTeams, currentMonth, driverDispatchActivity, findFleetDriver, fleetActivity,
  parsePersonKey, presenceDays, recordsOf, summarize, undeclaredLateArrivals,
} from '../../../../../lib/personnel';
import { Card, EmptyState, Stat, Tabs, buttonGhost, buttonSecondary, mad, nf } from '../../../../../components/dispatch/DispatchUI';
import { DeclareModal, PersonFormModal, useHrRights } from './forms';
import { downloadFichePdf, recordDetails } from './fichePdf';

const TONE: Record<PersonnelRecordType, string> = {
  retard: 'bg-amber-50 text-amber-800 ring-amber-200',
  absence: 'bg-orange-50 text-orange-800 ring-orange-200',
  comportement: 'bg-red-50 text-red-700 ring-red-200',
  avertissement: 'bg-rose-50 text-rose-800 ring-rose-200',
  incident: 'bg-violet-50 text-violet-700 ring-violet-200',
  felicitation: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  note: 'bg-slate-100 text-slate-700 ring-slate-200',
};
const longDay = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const shortDay = (d?: string) => (d ? new Date(d).toLocaleDateString('fr-FR') : '—');
const monthLabel = (m: string) => { const [y, mo] = m.split('-').map(Number); const s = new Date(y, mo - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); return s.charAt(0).toUpperCase() + s.slice(1); };
const addMonths = (m: string, n: number) => { const [y, mo] = m.split('-').map(Number); const d = new Date(y, mo - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

type Tab = 'historique' | 'activite' | 'infos';

export default function PersonnelProfilePage() {
  const { key = '' } = useParams();
  const navigate = useNavigate();
  const store = useDispatchGazStore();
  const { drivers, convoyeurs, staff, personnelExtras, personnelRecords, pointages, hrStartTime } = store;
  const fleetChauffeurs = useChauffeurStore((s) => s.chauffeurs);
  const vehicules = useVehiculeStore((s) => s.vehicules);
  const missions = useMissionStore((s) => s.missions);
  const tickets = useCarburantStore((s) => s.tickets);
  const infractions = useInfractionStore((s) => s.infractions);
  const { canEdit, canDelete } = useHrRights();
  const [tab, setTab] = useState<Tab>('historique');
  const [filter, setFilter] = useState<PersonnelRecordType | ''>('');
  const [declare, setDeclare] = useState<{ type?: PersonnelRecordType; date?: string; time?: string; minutes?: number } | null>(null);
  const [editing, setEditing] = useState(false);

  const parsed = parsePersonKey(key);
  const person = useMemo(() => buildDirectory({ drivers, convoyeurs, staff: staff || [], extras: personnelExtras || [] }).find((p) => p.key === key), [drivers, convoyeurs, staff, personnelExtras, key]);
  const records = useMemo(() => (person ? recordsOf(person, personnelRecords || []) : []), [person, personnelRecords]);
  const month = currentMonth();
  const start = hrStartTime || '08:00';

  if (!parsed || !person) {
    return (
      <div className="space-y-4">
        <Link to="/dispatch/gaz/hr/personnel" className={`${buttonGhost} -ml-3`}><ArrowLeft className="h-4 w-4" /> Répertoire du personnel</Link>
        <Card><EmptyState>Cette personne n’est plus dans le répertoire.</EmptyState></Card>
      </div>
    );
  }

  const sum = summarize(records, month);
  const toDeclare = undeclaredLateArrivals(person, pointages, records, start, addMonths(month, -2) + '-01');
  const shown = filter ? records.filter((r) => r.type === filter) : records;
  const fleet = findFleetDriver(person, fleetChauffeurs);
  const fleetData = fleet ? fleetActivity(fleet.chauffeur, month, { vehicules, missions, tickets, infractions }) : null;
  const dispatchData = person.kind === 'driver' ? driverDispatchActivity(person.id, month, store) : null;
  const months = [0, 1, 2].map((i) => addMonths(month, -i));

  const removeRecord = (id: string) => { if (window.confirm('Supprimer cette déclaration de la fiche ?')) { store.deletePersonnelRecord(id); toast.success('Déclaration supprimée'); } };
  const removePerson = () => {
    if (!window.confirm(`Supprimer ${person.fullName} du répertoire ?\nSa fiche et ses ${records.length} déclaration(s) seront supprimées. Pour un départ, passez plutôt son statut à « Inactif ».`)) return;
    records.forEach((r) => store.deletePersonnelRecord(r.id));
    store.deleteStaff(person.id);
    navigate('/dispatch/gaz/hr/personnel', { replace: true });
  };

  return (
    <div className="space-y-6">
      <Link to="/dispatch/gaz/hr/personnel" className={`${buttonGhost} -ml-3`}><ArrowLeft className="h-4 w-4" /> Répertoire du personnel</Link>

      <Card bodyClass="p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-start">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-blue-50 text-lg font-bold text-blue-700">{`${person.prenom[0] || ''}${person.nom[0] || ''}`.toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold text-slate-900">{person.fullName}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
              <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700">{person.fonction}</span>
              {person.company && <span className={`rounded-full px-2 py-0.5 font-medium ${getCompany(person.company).badge}`}>{getCompany(person.company).name}</span>}
              <span className={`rounded-full px-2 py-0.5 font-medium ${person.status === 'actif' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>{person.status === 'actif' ? 'Actif' : 'Inactif'}</span>
            </div>
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
              {person.phone && <a href={`tel:${person.phone.replace(/\s/g, '')}`} className="inline-flex items-center gap-1 text-blue-700 hover:underline"><Phone className="h-3.5 w-3.5" />{person.phone}</a>}
              {person.cin && <span>CIN {person.cin}</span>}
              {person.cnss && <span>CNSS {person.cnss}</span>}
              {person.dateEmbauche && <span>Embauché(e) le {shortDay(person.dateEmbauche)}</span>}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => downloadFichePdf(person, records)} className={buttonSecondary}><Download className="h-4 w-4" /> Fiche PDF</button>
            {canEdit && <button type="button" onClick={() => setEditing(true)} className={buttonSecondary}><Pencil className="h-4 w-4" /> Modifier</button>}
          </div>
        </div>

        {canEdit && (
          <div className="mt-5 border-t border-slate-100 pt-4">
            <p className="mb-2 text-sm font-medium text-slate-700">Déclarer</p>
            <div className="flex flex-wrap gap-2" aria-label="Déclarer">
              {RECORD_TYPES.map((t) => (
                <button key={t} type="button" onClick={() => setDeclare({ type: t })} className={`rounded-lg px-3 py-1.5 text-sm font-medium ring-1 ring-inset transition-colors hover:brightness-95 ${TONE[t]}`}>{RECORD_LABEL[t]}</button>
              ))}
            </div>
          </div>
        )}
      </Card>

      {toDeclare.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4" role="region" aria-label="Pointages en retard à vérifier">
          <p className="flex items-center gap-2 text-sm font-semibold text-amber-900"><Clock className="h-4 w-4" /> {toDeclare.length} pointage(s) après {start} non déclaré(s)</p>
          <ul className="mt-2 divide-y divide-amber-200/70">
            {toDeclare.slice(0, 8).map((l) => (
              <li key={l.day} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm text-amber-900">
                <span>{longDay(l.day)} · pointé à <strong>{l.time}</strong> ({l.minutes} min après {start})</span>
                {canEdit && <button type="button" onClick={() => setDeclare({ type: 'retard', date: l.day, time: l.time, minutes: l.minutes })} className="rounded-lg bg-white px-3 py-1 text-xs font-semibold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100">Déclarer le retard</button>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Présence ce mois" value={person.kind === 'staff' ? '—' : `${presenceDays(person, pointages, month)} j`} sub={person.kind === 'staff' ? 'Pas de pointage pour ce poste' : 'jours avec un pointage'} />
        <Stat label="Retards" value={sum.month.retard} tone={sum.month.retard ? 'warning' : undefined} sub={`ce mois · ${sum.total.retard} au total`} />
        <Stat label="Comportement, avertissements, incidents" value={sum.total.comportement + sum.total.avertissement + sum.total.incident} tone={sum.total.comportement + sum.total.avertissement ? 'critical' : undefined} sub={`${sum.total.absence} absence(s) au total`} />
        <Stat label="Félicitations" value={sum.total.felicitation} tone={sum.total.felicitation ? 'good' : undefined} sub="au total" />
      </div>

      <Card bodyClass="p-0">
        <div className="px-3 pt-2">
          <Tabs<Tab> label="Fiche" value={tab} onChange={setTab} tabs={[{ id: 'historique', label: `Historique (${records.length})` }, { id: 'activite', label: 'Activité sur la plateforme' }, { id: 'infos', label: 'Informations' }]} />
        </div>

        {tab === 'historique' && (
          <div className="p-5">
            <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Type de déclaration">
              <button type="button" onClick={() => setFilter('')} aria-pressed={!filter} className={`rounded-full px-3 py-1 text-xs font-semibold ${!filter ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}>Tout ({records.length})</button>
              {RECORD_TYPES.filter((t) => sum.total[t]).map((t) => (
                <button key={t} type="button" onClick={() => setFilter(filter === t ? '' : t)} aria-pressed={filter === t} className={`rounded-full px-3 py-1 text-xs font-semibold ${filter === t ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'}`}>{RECORD_LABEL[t]} ({sum.total[t]})</button>
              ))}
            </div>
            {shown.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">{records.length ? 'Aucune déclaration de ce type.' : 'Aucune déclaration sur cette fiche pour l’instant.'}</p>
            ) : (
              <ol className="relative space-y-4 border-l border-slate-200 pl-5" aria-label="Historique">
                {shown.map((r) => (
                  <li key={r.id} className="relative">
                    <span className={`absolute -left-[27px] top-1.5 h-3 w-3 rounded-full ring-4 ring-white ${r.type === 'felicitation' ? 'bg-emerald-500' : r.type === 'note' ? 'bg-slate-400' : r.type === 'retard' || r.type === 'absence' ? 'bg-amber-500' : 'bg-red-500'}`} />
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONE[r.type]}`}>{RECORD_LABEL[r.type]}</span>
                          <span className="text-sm font-medium text-slate-900">{longDay(r.date)}</span>
                          {recordDetails(r) && <span className="text-sm text-slate-600">· {recordDetails(r)}</span>}
                        </div>
                        {r.description && <p className="mt-1 whitespace-pre-line text-sm text-slate-700">{r.description}</p>}
                        <p className="mt-1 text-xs text-slate-400">Déclaré {r.recordedBy ? `par ${r.recordedBy} ` : ''}le {shortDay(r.createdAt)}</p>
                      </div>
                      {canDelete && <button type="button" onClick={() => removeRecord(r.id)} aria-label="Supprimer la déclaration" className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {tab === 'activite' && (
          <div className="space-y-6 p-5">
            <section>
              <h3 className="mb-2 text-sm font-semibold text-slate-900">Afro Dispatch</h3>
              {person.kind === 'staff' ? (
                <p className="text-sm text-slate-500">Pas d’activité suivie dans Afro Dispatch pour ce poste.</p>
              ) : (
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <table className="w-full text-sm">
                    <thead className="border-b border-slate-100 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <tr><th className="px-3 py-2">Mois</th><th className="px-3 py-2 text-right">Présence</th><th className="px-3 py-2 text-right">Retards</th>{person.kind === 'driver' && <><th className="hidden px-3 py-2 text-right sm:table-cell">Ventes</th><th className="px-3 py-2 text-right">Chiffre</th></>}</tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {months.map((m) => {
                        const a = person.kind === 'driver' ? driverDispatchActivity(person.id, m, store) : null;
                        return (
                          <tr key={m}>
                            <td className="px-3 py-2 font-medium text-slate-900">{monthLabel(m)}{m === month ? <span className="ml-1 text-xs font-normal text-slate-400">(en cours)</span> : null}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{presenceDays(person, pointages, m)} j</td>
                            <td className="px-3 py-2 text-right tabular-nums">{records.filter((r) => r.type === 'retard' && r.date.startsWith(m)).length}</td>
                            {a && <><td className="hidden px-3 py-2 text-right tabular-nums sm:table-cell">{a.salesCount} · {nf(a.bottles)} btl</td><td className="px-3 py-2 text-right tabular-nums">{mad(a.salesAmount)}</td></>}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              {dispatchData && (
                <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
                  <div><dt className="text-xs text-slate-500">Chargements ce mois</dt><dd className="font-medium text-slate-900">{dispatchData.loads} jour(s) · {nf(dispatchData.loaded)} btl</dd></div>
                  <div><dt className="text-xs text-slate-500">Ventes à crédit ce mois</dt><dd className="font-medium text-slate-900">{mad(dispatchData.unpaid)}</dd></div>
                  <div><dt className="text-xs text-slate-500">Dépenses ce mois</dt><dd className="font-medium text-slate-900">{mad(dispatchData.expenses)}</dd></div>
                  <div><dt className="text-xs text-slate-500">Dernière vente</dt><dd className="font-medium text-slate-900">{shortDay(dispatchData.lastSale)}</dd></div>
                </dl>
              )}
              {dispatchData && dispatchData.paySlips.length > 0 && (
                <div className="mt-3">
                  <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Fiches de paie</p>
                  <ul className="flex flex-wrap gap-2 text-sm">
                    {dispatchData.paySlips.map((s) => <li key={s.id} className="rounded-lg bg-slate-50 px-3 py-1.5 ring-1 ring-slate-200">{monthLabel(s.month)} · commission {mad(s.totalCommission)}{s.acompte ? ` · acompte ${mad(s.acompte)}` : ''}</li>)}
                  </ul>
                </div>
              )}
              {person.kind === 'convoyeur' && (
                <p className="mt-3 text-sm text-slate-700">Ce mois-ci avec : {convoyeurTeams(person, pointages, drivers, month).map((t) => `${t.name} (${t.days} j)`).join(', ') || 'aucun pointage'}</p>
              )}
            </section>

            <section>
              <h3 className="mb-2 text-sm font-semibold text-slate-900">FleetOps</h3>
              {!fleet || !fleetData ? (
                <p className="text-sm text-slate-500">Aucune fiche chauffeur FleetOps avec {person.cin ? 'la même CIN ou ' : ''}le même nom.</p>
              ) : (
                <>
                  <p className="mb-2 text-xs text-slate-500">Fiche FleetOps « {fleet.chauffeur.prenom} {fleet.chauffeur.nom} », reconnue par {fleet.matchedBy === 'CIN' ? 'la CIN' : 'le nom'}.</p>
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
                    <div><dt className="text-xs text-slate-500">Permis</dt><dd className="font-medium text-slate-900">{fleet.chauffeur.categoriePermis}{fleet.chauffeur.dateExpirationPermis ? ` · expire le ${shortDay(fleet.chauffeur.dateExpirationPermis)}` : ''}</dd></div>
                    <div><dt className="text-xs text-slate-500">Certificat médical</dt><dd className="font-medium text-slate-900">{fleet.chauffeur.dateExpirationCertificatMedical ? `expire le ${shortDay(fleet.chauffeur.dateExpirationCertificatMedical)}` : '—'}</dd></div>
                    <div><dt className="text-xs text-slate-500">Véhicule</dt><dd className="font-medium text-slate-900">{fleetData.vehicule ? fleetData.vehicule.immatriculation : '—'}</dd></div>
                    <div><dt className="text-xs text-slate-500">Score FleetOps</dt><dd className="font-medium text-slate-900">{fleet.chauffeur.score}/100</dd></div>
                    <div><dt className="text-xs text-slate-500">Missions ce mois</dt><dd className="font-medium text-slate-900">{fleetData.missionsDone}/{fleetData.missions} · {nf(fleetData.km)} km</dd></div>
                    <div><dt className="text-xs text-slate-500">Pleins ce mois</dt><dd className="font-medium text-slate-900">{fleetData.pleins} · {nf(fleetData.litres)} L</dd></div>
                    <div><dt className="text-xs text-slate-500">Infractions (total)</dt><dd className={`font-medium ${fleetData.infractions ? 'text-red-700' : 'text-slate-900'}`}>{fleetData.infractions}{fleetData.infractions ? ` · ${mad(fleetData.amendes)} · ${fleetData.points} pt(s)` : ''}</dd></div>
                    <div><dt className="text-xs text-slate-500">Amendes non payées</dt><dd className="font-medium text-slate-900">{fleetData.infractionsUnpaid}</dd></div>
                  </dl>
                  {fleetData.infractions > 0 && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500"><AlertTriangle className="h-3.5 w-3.5" /> Dernière infraction le {shortDay(fleetData.lastInfraction)} : détail dans FleetOps › Infractions.</p>
                  )}
                </>
              )}
            </section>
          </div>
        )}

        {tab === 'infos' && (
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 p-5 text-sm sm:grid-cols-2">
            {([
              ['Fonction', person.fonction], ['Société', person.company ? getCompany(person.company).name : '—'], ['Statut', person.status === 'actif' ? 'Actif' : 'Inactif'],
              ['Téléphone', person.phone || '—'], ['Email', person.email || '—'], ['CIN', person.cin || '—'], ['N° CNSS', person.cnss || '—'], ['Adresse', person.address || '—'],
              ["Date d'embauche", person.dateEmbauche ? shortDay(person.dateEmbauche) : '—'], ["Contact d'urgence", [person.urgenceNom, person.urgenceTel].filter(Boolean).join(' · ') || '—'],
              ['Notes', person.notes || '—'],
            ] as [string, string][]).map(([k, v]) => <div key={k}><dt className="text-xs text-slate-500">{k}</dt><dd className="whitespace-pre-line text-slate-900">{v}</dd></div>)}
            {canDelete && person.kind === 'staff' && (
              <div className="sm:col-span-2"><button type="button" onClick={removePerson} className={`${buttonGhost} text-red-600 hover:bg-red-50`}><Trash2 className="h-4 w-4" /> Supprimer du répertoire</button></div>
            )}
            {person.kind !== 'staff' && <p className="text-xs text-slate-500 sm:col-span-2">Les {person.kind === 'driver' ? 'chauffeurs' : 'convoyeurs'} se suppriment depuis la page {person.kind === 'driver' ? 'Chauffeurs' : 'Convoyeurs'} ; passez plutôt le statut à « Inactif » pour garder l’historique.</p>}
          </dl>
        )}
      </Card>

      {declare && <DeclareModal person={person} initial={declare} onClose={() => setDeclare(null)} />}
      {editing && <PersonFormModal person={person} onClose={() => setEditing(false)} />}
    </div>
  );
}
