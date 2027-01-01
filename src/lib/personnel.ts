/**
 * Personnel directory of Afro Dispatch: drivers, convoyeurs and other staff, the declarations on their file
 * (late arrivals, absences, behaviour…), and what the platform already knows about them (Dispatch and FleetOps).
 */
import type {
  Convoyeur, DispatchGazDriver, DispatchStaffMember, GazExpense, GazPaySlip, GazPointage, GazSale, PersonKind, PersonnelExtra,
  PersonnelRecord, PersonnelRecordType, StaffFunction, StockDispatch,
} from '../stores/useDispatchGazStore';
import type { CompanyId } from './dispatchCompanies';
import type { Chauffeur, Mission, TicketCarburant, Vehicule } from '../types';
import type { Infraction } from '../stores/useInfractionStore';
import { isPointageOn, localDay } from './dispatchDates';

export const RECORD_LABEL: Record<PersonnelRecordType, string> = {
  retard: 'Retard', absence: 'Absence', comportement: 'Comportement inapproprié', avertissement: 'Avertissement',
  incident: 'Incident', felicitation: 'Félicitation', note: 'Note',
};
export const RECORD_TYPES = Object.keys(RECORD_LABEL) as PersonnelRecordType[];
/** Declarations that weigh against the person (used for the "incidents" counts). */
export const NEGATIVE: PersonnelRecordType[] = ['retard', 'absence', 'comportement', 'avertissement', 'incident'];
export const SEVERITY_LABEL = { mineure: 'Mineure', moyenne: 'Moyenne', grave: 'Grave' } as const;
export const LEVEL_LABEL = { verbal: 'Avertissement verbal', ecrit: 'Avertissement écrit', mise_a_pied: 'Mise à pied' } as const;

export const STAFF_FUNCTION_LABEL: Record<StaffFunction, string> = {
  vendeur_comptoir: 'Vendeur comptoir', magasinier: 'Magasinier', caissier: 'Caissier', administratif: 'Administratif',
  mecanicien: 'Mécanicien', securite: 'Sécurité', manutentionnaire: 'Manutentionnaire', autre: 'Autre',
};

export interface PersonEntry {
  key: string;
  kind: PersonKind;
  id: string;
  nom: string;
  prenom: string;
  fullName: string;
  fonction: string;
  phone: string;
  email: string;
  cin: string;
  cnss: string;
  address: string;
  company?: CompanyId;
  status: 'actif' | 'inactif';
  dateEmbauche?: string;
  urgenceNom?: string;
  urgenceTel?: string;
  notes?: string;
}

export const personKey = (kind: PersonKind, id: string) => `${kind}-${id}`;
export function parsePersonKey(key: string): { kind: PersonKind; id: string } | null {
  const m = /^(driver|convoyeur|staff)-(.+)$/.exec(key);
  return m ? { kind: m[1] as PersonKind, id: m[2] } : null;
}
const extraKey = (kind: PersonKind, id: string) => `${kind}:${id}`;

export function buildDirectory(input: {
  drivers: DispatchGazDriver[]; convoyeurs: Convoyeur[]; staff: DispatchStaffMember[]; extras: PersonnelExtra[];
}): PersonEntry[] {
  const extra = (kind: PersonKind, id: string) => input.extras.find((x) => x.key === extraKey(kind, id)) || ({} as Partial<PersonnelExtra>);
  const make = (kind: PersonKind, id: string, p: { nom: string; prenom: string; phone?: string; email?: string; cin?: string; cnss?: string; address?: string; company?: CompanyId; status: 'actif' | 'inactif' }, fonction: string, dateEmbauche?: string): PersonEntry => {
    const x = extra(kind, id);
    return {
      key: personKey(kind, id), kind, id, nom: p.nom || '', prenom: p.prenom || '', fullName: `${p.prenom || ''} ${p.nom || ''}`.trim() || 'Sans nom',
      fonction, phone: p.phone || '', email: p.email || '', cin: p.cin || '', cnss: p.cnss || '', address: p.address || '', company: p.company,
      status: p.status || 'actif', dateEmbauche: x.dateEmbauche || dateEmbauche, urgenceNom: x.urgenceNom, urgenceTel: x.urgenceTel, notes: x.notes,
    };
  };
  return [
    ...input.drivers.map((d) => make('driver', d.id, d, 'Chauffeur')),
    ...input.convoyeurs.map((c) => make('convoyeur', c.id, c, 'Convoyeur')),
    ...(input.staff || []).map((s) => make('staff', s.id, s, s.fonction === 'autre' && s.fonctionLabel ? s.fonctionLabel : STAFF_FUNCTION_LABEL[s.fonction] || 'Autre')),
  ].sort((a, b) => `${a.nom} ${a.prenom}`.localeCompare(`${b.nom} ${b.prenom}`, 'fr'));
}

export const recordsOf = (e: Pick<PersonEntry, 'kind' | 'id'>, records: PersonnelRecord[]) =>
  (records || []).filter((r) => r.personKind === e.kind && r.personId === e.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

const monthOf = (day: string) => day.slice(0, 7);
export const currentMonth = () => localDay(new Date()).slice(0, 7);

export interface RecordSummary { month: Record<PersonnelRecordType, number>; total: Record<PersonnelRecordType, number>; incidentsMonth: number; last?: PersonnelRecord }
export function summarize(records: PersonnelRecord[], month = currentMonth()): RecordSummary {
  const zero = () => Object.fromEntries(RECORD_TYPES.map((t) => [t, 0])) as Record<PersonnelRecordType, number>;
  const s: RecordSummary = { month: zero(), total: zero(), incidentsMonth: 0, last: records[0] };
  records.forEach((r) => {
    s.total[r.type] += 1;
    if (monthOf(r.date) === month) s.month[r.type] += 1;
  });
  s.incidentsMonth = NEGATIVE.reduce((n, t) => n + s.month[t], 0);
  return s;
}

/** Check-ins of the person: drivers check in themselves (by id or e-mail), convoyeurs are named on the driver's check-in. */
export function pointagesOf(e: PersonEntry, pointages: GazPointage[]) {
  if (e.kind === 'driver') return pointages.filter((p) => p.driverId === e.id || (!!e.email && p.driverId === e.email));
  if (e.kind === 'convoyeur') return pointages.filter((p) => p.convoyeurId === e.id || (p.convoyeursIds || []).includes(e.id));
  return [];
}

/** Local arrival time (HH:MM) of a check-in; null for manual check-ins of a past day, stamped at noon without a real time. */
export function arrivalTime(p: GazPointage): string | null {
  if (!p.timestamp) return null;
  const d = new Date(p.timestamp);
  if (Number.isNaN(d.getTime())) return null;
  if (d.getHours() === 12 && d.getMinutes() === 0 && d.getSeconds() === 0 && d.getMilliseconds() === 0) return null;
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
const minutes = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
export const minutesLate = (arrival: string, start: string) => Math.max(0, minutes(arrival) - minutes(start));

/** Check-ins after the expected arrival time that are not declared yet (one per day, earliest check-in). */
export function undeclaredLateArrivals(e: PersonEntry, pointages: GazPointage[], records: PersonnelRecord[], start: string, since?: string) {
  const byDay = new Map<string, string>();
  pointagesOf(e, pointages).forEach((p) => {
    const t = arrivalTime(p);
    if (!t) return;
    const day = p.timestamp ? localDay(p.timestamp) : p.date;
    if (since && day < since) return;
    const prev = byDay.get(day);
    if (!prev || t < prev) byDay.set(day, t);
  });
  const declared = new Set(records.filter((r) => r.type === 'retard').map((r) => r.date));
  return [...byDay.entries()]
    .filter(([day, t]) => minutesLate(t, start) > 0 && !declared.has(day))
    .map(([day, time]) => ({ day, time, minutes: minutesLate(time, start) }))
    .sort((a, b) => b.day.localeCompare(a.day));
}

/** Days with a check-in during the month. */
export const presenceDays = (e: PersonEntry, pointages: GazPointage[], month: string) =>
  new Set(pointagesOf(e, pointages).map((p) => (p.timestamp ? localDay(p.timestamp) : p.date)).filter((d) => monthOf(d) === month)).size;

/** Afro Dispatch activity of a driver during a month. */
export function driverDispatchActivity(driverId: string, month: string, data: { sales: GazSale[]; stockDispatches: StockDispatch[]; expenses: GazExpense[]; paySlips: GazPaySlip[] }) {
  const inMonth = (iso: string) => localDay(iso).slice(0, 7) === month;
  const sales = data.sales.filter((s) => s.driverId === driverId && inMonth(s.date));
  const loads = data.stockDispatches.filter((d) => d.driverId === driverId && inMonth(d.date));
  const expenses = data.expenses.filter((x) => x.driverId === driverId && inMonth(x.date));
  const lastSale = data.sales.filter((s) => s.driverId === driverId).map((s) => s.date).sort().pop();
  return {
    salesCount: sales.length,
    bottles: sales.reduce((n, s) => n + (s.quantity || 0), 0),
    salesAmount: sales.reduce((n, s) => n + (s.totalPrice || 0), 0),
    unpaid: sales.filter((s) => s.paymentMethod === 'credit' || s.status === 'non payé').reduce((n, s) => n + (s.totalPrice || 0), 0),
    loads: new Set(loads.map((d) => localDay(d.date))).size,
    loaded: loads.reduce((n, d) => n + (d.quantity || 0), 0),
    expenses: expenses.reduce((n, x) => n + (x.amount || 0), 0),
    lastSale,
    paySlips: data.paySlips.filter((p) => p.driverId === driverId).sort((a, b) => b.month.localeCompare(a.month)).slice(0, 6),
  };
}

/** Drivers a convoyeur went out with during the month (from the check-ins). */
export function convoyeurTeams(e: PersonEntry, pointages: GazPointage[], drivers: DispatchGazDriver[], month: string) {
  const counts = new Map<string, number>();
  pointagesOf(e, pointages).filter((p) => (p.timestamp ? localDay(p.timestamp) : p.date).slice(0, 7) === month).forEach((p) => {
    const d = drivers.find((x) => x.id === p.driverId || x.email === p.driverId);
    const name = d ? `${d.prenom} ${d.nom}` : 'Chauffeur inconnu';
    counts.set(name, (counts.get(name) || 0) + 1);
  });
  return [...counts.entries()].map(([name, days]) => ({ name, days })).sort((a, b) => b.days - a.days);
}

const norm = (s?: string) => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const normCin = (s?: string) => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** The same person in FleetOps: same CIN, otherwise same first and last name. */
export function findFleetDriver(e: PersonEntry, chauffeurs: Chauffeur[]) {
  if (e.cin) {
    const byCin = chauffeurs.find((c) => normCin(c.cin) && normCin(c.cin) === normCin(e.cin));
    if (byCin) return { chauffeur: byCin, matchedBy: 'CIN' as const };
  }
  const name = norm(`${e.prenom} ${e.nom}`);
  const byName = chauffeurs.find((c) => norm(`${c.prenom} ${c.nom}`) === name || norm(`${c.nom} ${c.prenom}`) === name);
  return byName ? { chauffeur: byName, matchedBy: 'nom' as const } : null;
}

/** FleetOps activity of a matched driver. */
export function fleetActivity(c: Chauffeur, month: string, data: { vehicules: Vehicule[]; missions: Mission[]; tickets: TicketCarburant[]; infractions: Infraction[] }) {
  const inMonth = (iso?: string) => !!iso && localDay(iso).slice(0, 7) === month;
  const missions = data.missions.filter((m) => m.chauffeurId === c.id);
  const monthMissions = missions.filter((m) => inMonth(m.dateDepartReelle || m.dateDepartPlanifiee));
  const done = monthMissions.filter((m) => m.status === 'terminee');
  const tickets = data.tickets.filter((t) => t.chauffeurId === c.id && inMonth(t.dateHeure));
  const infractions = data.infractions.filter((i) => i.chauffeurId === c.id);
  const vehicule = data.vehicules.find((v) => v.chauffeurAssigneId === c.id) || data.vehicules.find((v) => v.id === c.vehiculeAssigneId);
  return {
    vehicule,
    missions: monthMissions.length,
    missionsDone: done.length,
    km: done.reduce((n, m) => n + (m.distanceReelle ?? m.distanceEstimee ?? 0), 0),
    pleins: tickets.length,
    litres: Math.round(tickets.reduce((n, t) => n + (t.volume || 0), 0)),
    infractions: infractions.length,
    infractionsUnpaid: infractions.filter((i) => i.status === 'non_payee').length,
    amendes: infractions.reduce((n, i) => n + (i.montant || 0), 0),
    points: infractions.reduce((n, i) => n + (i.pointsRetires || 0), 0),
    lastInfraction: infractions.map((i) => i.date).sort().pop(),
  };
}

export { isPointageOn };
