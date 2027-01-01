/**
 * FleetOps monthly reports, computed from the data entered in the app (fuel tickets, maintenances, oil changes,
 * tyres, variable charges, missions, fines, leasing). No API: a month's report exists as soon as the month is over.
 */
import type { Mission, TicketCarburant, ApprovisionnementStation, Vehicule, Chauffeur, LeasingContrat } from '../types';
import type { Maintenance } from '../stores/useMaintenanceStore';
import type { Vidange } from '../stores/useVidangeStore';
import type { Pneu } from '../stores/usePneuStore';
import type { ChargeVariable } from '../stores/useChargeVariableStore';
import type { Infraction } from '../stores/useInfractionStore';

export type MonthKey = string; // YYYY-MM

export interface FleetData {
  vehicules: Vehicule[];
  chauffeurs: Chauffeur[];
  tickets: TicketCarburant[];
  supplies: ApprovisionnementStation[];
  maintenances: Maintenance[];
  vidanges: Vidange[];
  pneus: Pneu[];
  charges: ChargeVariable[];
  missions: Mission[];
  infractions: Infraction[];
  contrats: LeasingContrat[];
}

export type CostCategory = 'carburant' | 'maintenance' | 'vidange' | 'pneus' | 'charges' | 'leasing' | 'amendes';
export const COST_LABEL: Record<CostCategory, string> = {
  carburant: 'Carburant', maintenance: 'Maintenance', vidange: 'Vidanges', pneus: 'Pneus', charges: 'Charges variables', leasing: 'Leasing', amendes: 'Amendes',
};
export const COST_CATEGORIES = Object.keys(COST_LABEL) as CostCategory[];
export type Costs = Record<CostCategory, number> & { total: number };

const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : 0);
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Month of a stored date, in local time ("2026-12-01" stays in December whatever the time zone). */
export function monthOf(date?: string): MonthKey {
  if (!date) return '';
  if (/^\d{4}-\d{2}(-\d{2})?$/.test(date)) return date.slice(0, 7);
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
export const monthKeyOf = (d: Date): MonthKey => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
export const addMonths = (m: MonthKey, n: number): MonthKey => {
  const [y, mo] = m.split('-').map(Number);
  const d = new Date(y, mo - 1 + n, 1);
  return monthKeyOf(d);
};
export const monthLabel = (m: MonthKey) => {
  const [y, mo] = m.split('-').map(Number);
  const name = MONTHS_FR[mo - 1] || '';
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} ${y}`;
};
/** First day of the month after `m`: the day its report becomes available. */
export const availableFrom = (m: MonthKey) => {
  const [y, mo] = addMonths(m, 1).split('-').map(Number);
  return new Date(y, mo - 1, 1);
};

const maintenanceDate = (m: Maintenance) => m.dateRealisation || m.datePrevue;
export const maintenanceCost = (m: Maintenance) =>
  num(m.coutTotalGlobal) || num(m.coutEstime) + (m.pieces || []).reduce((s, p) => s + num(p.quantite) * num(p.prixUnitaire), 0);
/** Only interventions carried out (or under way) count as spending; planned ones are listed apart. */
const maintenanceCounts = (m: Maintenance) => m.status === 'terminee' || m.status === 'en_cours';
const missionDate = (m: Mission) => m.dateDepartReelle || m.dateDepartPlanifiee;
const leasingActive = (c: LeasingContrat, month: MonthKey) => monthOf(c.dateDebut) <= month && (!c.dateFin || monthOf(c.dateFin) >= month);

/** Month of the first operational record (leasing alone does not start the reports). */
export function firstDataMonth(d: FleetData): MonthKey | null {
  const months = [
    ...d.tickets.map((t) => monthOf(t.dateHeure)),
    ...d.supplies.map((s) => monthOf(s.date)),
    ...d.maintenances.filter((m) => m.status !== 'annulee').map((m) => monthOf(maintenanceDate(m))),
    ...d.vidanges.map((v) => monthOf(v.date)),
    ...d.pneus.map((p) => monthOf(p.dateMontage)),
    ...d.charges.map((c) => monthOf(c.date)),
    ...d.missions.map((m) => monthOf(missionDate(m))),
    ...d.infractions.map((i) => monthOf(i.date)),
  ].filter(Boolean).sort();
  return months[0] || null;
}

/** Closed months that have a report (newest first) and the month in progress. */
export function reportMonths(d: FleetData, now = new Date()) {
  const current = monthKeyOf(now);
  const first = firstDataMonth(d);
  const closed: MonthKey[] = [];
  if (first) for (let m = addMonths(current, -1); m >= first; m = addMonths(m, -1)) closed.push(m);
  return { current, closed, first };
}

/** Fuel distance per ticket: kilometres since the same vehicle's previous fill-up. */
function ticketDistances(tickets: TicketCarburant[]) {
  const byVehicle = new Map<string, TicketCarburant[]>();
  tickets.forEach((t) => byVehicle.set(t.vehiculeId, [...(byVehicle.get(t.vehiculeId) || []), t]));
  const dist = new Map<string, number>();
  byVehicle.forEach((list) => {
    const sorted = [...list].sort((a, b) => a.dateHeure.localeCompare(b.dateHeure));
    sorted.forEach((t, i) => {
      const prev = sorted[i - 1];
      if (prev && num(t.kilometrageAuPlein) > num(prev.kilometrageAuPlein)) dist.set(t.id, num(t.kilometrageAuPlein) - num(prev.kilometrageAuPlein));
    });
  });
  return dist;
}

const emptyCosts = (): Costs => ({ carburant: 0, maintenance: 0, vidange: 0, pneus: 0, charges: 0, leasing: 0, amendes: 0, total: 0 });

/** Spending of the month, by category, optionally for one vehicle. */
export function monthCosts(d: FleetData, month: MonthKey, vehiculeId?: string): Costs {
  const v = (id: string) => !vehiculeId || id === vehiculeId;
  const c = emptyCosts();
  d.tickets.forEach((t) => { if (v(t.vehiculeId) && monthOf(t.dateHeure) === month) c.carburant += num(t.coutTotal); });
  d.maintenances.forEach((m) => { if (v(m.vehiculeId) && maintenanceCounts(m) && monthOf(maintenanceDate(m)) === month) c.maintenance += maintenanceCost(m); });
  d.vidanges.forEach((x) => { if (v(x.vehiculeId) && monthOf(x.date) === month) c.vidange += num(x.cout); });
  d.pneus.forEach((p) => { if (v(p.vehiculeId) && monthOf(p.dateMontage) === month) c.pneus += num(p.cout); });
  d.charges.forEach((x) => { if (v(x.vehiculeId) && monthOf(x.date) === month) c.charges += num(x.montant); });
  d.contrats.forEach((x) => { if (v(x.vehiculeId) && leasingActive(x, month)) c.leasing += num(x.montantMensuel); });
  d.infractions.forEach((x) => { if (v(x.vehiculeId) && monthOf(x.date) === month) c.amendes += num(x.montant); });
  COST_CATEGORIES.forEach((k) => { c[k] = r2(c[k]); });
  c.total = r2(COST_CATEGORIES.reduce((s, k) => s + c[k], 0));
  return c;
}

export interface VehicleRow extends Costs {
  id: string; immatriculation: string; modele: string;
  pleins: number; litres: number; km: number; l100: number | null; costPerKm: number | null;
}
export interface DriverRow {
  id: string; name: string; pleins: number; litres: number; missions: number; missionsDone: number; missionKm: number;
  infractions: number; amendes: number; points: number;
}

export interface MonthlyReport {
  month: MonthKey;
  label: string;
  costs: Costs;
  previous: (Costs & { km: number; litres: number }) | null;
  km: number;
  litres: number;
  l100: number | null;
  costPerKm: number | null;
  fuel: { pleins: number; litres: number; cost: number; avgPrice: number | null; interne: number; externe: number };
  supplies: { count: number; litres: number; cost: number };
  vehicles: VehicleRow[];
  drivers: DriverRow[];
  maintenance: {
    items: { id: string; date: string; vehicule: string; type: string; description: string; status: string; cost: number; counted: boolean }[];
    byType: Record<string, { count: number; cost: number }>;
    done: number; planned: number; cancelled: number; plannedCost: number;
  };
  vidanges: { id: string; date: string; vehicule: string; km: number; litres?: number; cost: number }[];
  pneus: { date: string; vehicule: string; tyres: number; cost: number }[];
  charges: { id: string; date: string; vehicule: string; description: string; amount: number }[];
  missions: { total: number; done: number; cancelled: number; other: number; km: number };
  infractions: { id: string; date: string; vehicule: string; driver: string; type: string; amount: number; points: number; status: string }[];
  leasing: { vehicule: string; organisme: string; amount: number }[];
  /** Total cost of up to 12 months ending with this one (oldest first), for the trend chart. */
  history: { month: MonthKey; total: number }[];
  isEmpty: boolean;
}

export function buildMonthlyReport(d: FleetData, month: MonthKey, first?: MonthKey | null): MonthlyReport {
  const vName = (id: string) => d.vehicules.find((v) => v.id === id)?.immatriculation || 'Véhicule supprimé';
  const cName = (id?: string) => {
    const c = id ? d.chauffeurs.find((x) => x.id === id) : undefined;
    return c ? `${c.prenom} ${c.nom}` : '';
  };
  const dist = ticketDistances(d.tickets);
  const tickets = d.tickets.filter((t) => monthOf(t.dateHeure) === month);
  const costs = monthCosts(d, month);

  // Fuel and distance, per vehicle and for the fleet
  const measured = tickets.filter((t) => dist.has(t.id));
  const km = measured.reduce((s, t) => s + dist.get(t.id)!, 0);
  const measuredLitres = measured.reduce((s, t) => s + num(t.volume), 0);
  const litres = tickets.reduce((s, t) => s + num(t.volume), 0);

  const vehicleIds = new Set<string>([
    ...tickets.map((t) => t.vehiculeId),
    ...d.maintenances.filter((m) => m.status !== 'annulee' && monthOf(maintenanceDate(m)) === month).map((m) => m.vehiculeId),
    ...d.vidanges.filter((x) => monthOf(x.date) === month).map((x) => x.vehiculeId),
    ...d.pneus.filter((p) => monthOf(p.dateMontage) === month).map((p) => p.vehiculeId),
    ...d.charges.filter((x) => monthOf(x.date) === month).map((x) => x.vehiculeId),
    ...d.contrats.filter((x) => leasingActive(x, month)).map((x) => x.vehiculeId),
    ...d.infractions.filter((x) => monthOf(x.date) === month).map((x) => x.vehiculeId),
    ...d.missions.filter((x) => monthOf(missionDate(x)) === month).map((x) => x.vehiculeId),
  ]);
  const vehicles: VehicleRow[] = [...vehicleIds].map((id) => {
    const v = d.vehicules.find((x) => x.id === id);
    const vt = tickets.filter((t) => t.vehiculeId === id);
    const vm = vt.filter((t) => dist.has(t.id));
    const vKm = vm.reduce((s, t) => s + dist.get(t.id)!, 0);
    const vLitres = vm.reduce((s, t) => s + num(t.volume), 0);
    const c = monthCosts(d, month, id);
    return {
      id, immatriculation: v?.immatriculation || 'Véhicule supprimé', modele: v ? `${v.marque} ${v.modele}` : '',
      ...c,
      pleins: vt.length,
      litres: r2(vt.reduce((s, t) => s + num(t.volume), 0)),
      km: vKm,
      l100: vKm > 0 ? r2((vLitres / vKm) * 100) : null,
      costPerKm: vKm > 0 ? r2(c.total / vKm) : null,
    };
  }).sort((a, b) => b.total - a.total || a.immatriculation.localeCompare(b.immatriculation));

  // Drivers
  const missions = d.missions.filter((m) => monthOf(missionDate(m)) === month);
  const infractions = d.infractions.filter((i) => monthOf(i.date) === month);
  const driverIds = new Set<string>([
    ...tickets.map((t) => t.chauffeurId), ...missions.map((m) => m.chauffeurId), ...infractions.map((i) => i.chauffeurId || ''),
  ].filter(Boolean));
  const drivers: DriverRow[] = [...driverIds].map((id) => {
    const dt = tickets.filter((t) => t.chauffeurId === id);
    const dm = missions.filter((m) => m.chauffeurId === id);
    const di = infractions.filter((i) => i.chauffeurId === id);
    return {
      id, name: cName(id) || 'Chauffeur supprimé',
      pleins: dt.length, litres: r2(dt.reduce((s, t) => s + num(t.volume), 0)),
      missions: dm.length, missionsDone: dm.filter((m) => m.status === 'terminee').length,
      missionKm: dm.filter((m) => m.status === 'terminee').reduce((s, m) => s + num(m.distanceReelle ?? m.distanceEstimee), 0),
      infractions: di.length, amendes: r2(di.reduce((s, i) => s + num(i.montant), 0)), points: di.reduce((s, i) => s + num(i.pointsRetires), 0),
    };
  }).sort((a, b) => a.name.localeCompare(b.name, 'fr'));

  // Maintenance
  const monthMaint = d.maintenances.filter((m) => monthOf(maintenanceDate(m)) === month)
    .sort((a, b) => maintenanceDate(a).localeCompare(maintenanceDate(b)));
  const byType: Record<string, { count: number; cost: number }> = {};
  monthMaint.filter(maintenanceCounts).forEach((m) => {
    const t = byType[m.type] || { count: 0, cost: 0 };
    byType[m.type] = { count: t.count + 1, cost: r2(t.cost + maintenanceCost(m)) };
  });

  // Tyres: one line per fitting
  const fittings = new Map<string, Pneu[]>();
  d.pneus.filter((p) => monthOf(p.dateMontage) === month).forEach((p) => {
    const k = p.montageId || `${p.vehiculeId}|${p.dateMontage.slice(0, 10)}`;
    fittings.set(k, [...(fittings.get(k) || []), p]);
  });

  let previous: MonthlyReport['previous'] = null;
  const prevMonth = addMonths(month, -1);
  if (!first || prevMonth >= first) {
    const pt = d.tickets.filter((t) => monthOf(t.dateHeure) === prevMonth);
    previous = {
      ...monthCosts(d, prevMonth),
      km: pt.filter((t) => dist.has(t.id)).reduce((s, t) => s + dist.get(t.id)!, 0),
      litres: r2(pt.reduce((s, t) => s + num(t.volume), 0)),
    };
  }

  const history: MonthlyReport['history'] = [];
  for (let i = 11; i >= 0; i--) {
    const m = addMonths(month, -i);
    if (first && m < first) continue;
    history.push({ month: m, total: monthCosts(d, m).total });
  }

  const supplies = d.supplies.filter((s) => monthOf(s.date) === month);
  const fuelCost = r2(tickets.reduce((s, t) => s + num(t.coutTotal), 0));
  const missionsDone = missions.filter((m) => m.status === 'terminee');

  return {
    month,
    label: monthLabel(month),
    costs,
    previous,
    km,
    litres: r2(litres),
    l100: km > 0 ? r2((measuredLitres / km) * 100) : null,
    costPerKm: km > 0 ? r2(costs.total / km) : null,
    fuel: {
      pleins: tickets.length, litres: r2(litres), cost: fuelCost, avgPrice: litres > 0 ? r2(fuelCost / litres) : null,
      interne: r2(tickets.filter((t) => t.lieu === 'interne').reduce((s, t) => s + num(t.volume), 0)),
      externe: r2(tickets.filter((t) => t.lieu !== 'interne').reduce((s, t) => s + num(t.volume), 0)),
    },
    supplies: { count: supplies.length, litres: r2(supplies.reduce((s, x) => s + num(x.volume), 0)), cost: r2(supplies.reduce((s, x) => s + num(x.coutTotal), 0)) },
    vehicles,
    drivers,
    maintenance: {
      items: monthMaint.map((m) => ({
        id: m.id, date: maintenanceDate(m), vehicule: vName(m.vehiculeId), type: m.type, description: m.description, status: m.status,
        cost: r2(maintenanceCost(m)), counted: maintenanceCounts(m),
      })),
      byType,
      done: monthMaint.filter((m) => m.status === 'terminee').length,
      planned: monthMaint.filter((m) => m.status === 'planifiee').length,
      cancelled: monthMaint.filter((m) => m.status === 'annulee').length,
      plannedCost: r2(monthMaint.filter((m) => m.status === 'planifiee').reduce((s, m) => s + maintenanceCost(m), 0)),
    },
    vidanges: d.vidanges.filter((x) => monthOf(x.date) === month).sort((a, b) => a.date.localeCompare(b.date))
      .map((x) => ({ id: x.id, date: x.date, vehicule: vName(x.vehiculeId), km: num(x.kilometrage), litres: x.quantiteHuile, cost: r2(num(x.cout)) })),
    pneus: [...fittings.values()].map((list) => ({ date: list[0].dateMontage, vehicule: vName(list[0].vehiculeId), tyres: list.length, cost: r2(list.reduce((s, p) => s + num(p.cout), 0)) }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    charges: d.charges.filter((x) => monthOf(x.date) === month).sort((a, b) => a.date.localeCompare(b.date))
      .map((x) => ({ id: x.id, date: x.date, vehicule: vName(x.vehiculeId), description: x.description, amount: r2(num(x.montant)) })),
    missions: {
      total: missions.length, done: missionsDone.length, cancelled: missions.filter((m) => m.status === 'annulee').length,
      other: missions.filter((m) => m.status !== 'terminee' && m.status !== 'annulee').length,
      km: missionsDone.reduce((s, m) => s + num(m.distanceReelle ?? m.distanceEstimee), 0),
    },
    infractions: infractions.sort((a, b) => a.date.localeCompare(b.date)).map((i) => ({
      id: i.id, date: i.date, vehicule: vName(i.vehiculeId), driver: cName(i.chauffeurId), type: i.type, amount: r2(num(i.montant)), points: num(i.pointsRetires), status: i.status,
    })),
    leasing: d.contrats.filter((x) => leasingActive(x, month)).map((x) => ({ vehicule: vName(x.vehiculeId), organisme: x.organisme, amount: r2(num(x.montantMensuel)) })),
    history,
    isEmpty: costs.total === 0 && tickets.length === 0 && missions.length === 0 && monthMaint.length === 0,
  };
}

/** Change in percent, or null when there is nothing to compare with. */
export const changePct = (now: number, before?: number | null) => (before && before > 0 ? Math.round(((now - before) / before) * 1000) / 10 : null);
