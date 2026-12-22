import type { Pneu, PneuPosition } from '../../../stores/usePneuStore';

export const POSITIONS: PneuPosition[] = ['avant_gauche', 'avant_droit', 'arriere_gauche_ext', 'arriere_gauche_int', 'arriere_droit_int', 'arriere_droit_ext', 'secours'];

export const POSITION_LABEL: Record<PneuPosition, string> = {
  avant_gauche: 'Avant gauche',
  avant_droit: 'Avant droit',
  arriere_gauche_ext: 'Arrière gauche ext.',
  arriere_gauche_int: 'Arrière gauche int.',
  arriere_droit_ext: 'Arrière droit ext.',
  arriere_droit_int: 'Arrière droit int.',
  secours: 'Secours',
};
export const POSITION_SHORT: Record<PneuPosition, string> = {
  avant_gauche: 'AVG', avant_droit: 'AVD', arriere_gauche_ext: 'ARG ext', arriere_gauche_int: 'ARG int',
  arriere_droit_ext: 'ARD ext', arriere_droit_int: 'ARD int', secours: 'Secours',
};

/** Local calendar day (YYYY-MM-DD) of an ISO date. */
export const dayOf = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

/** Price of a tyre, 0 when it was saved without a valid amount. */
export const tyreCost = (p: Pick<Pneu, 'cout'>) => (Number.isFinite(p.cout) ? p.cout : 0);

/** A visit at which one or several tyres of a vehicle were fitted. */
export interface Montage {
  key: string;
  vehiculeId: string;
  date: string;
  day: string;
  kilometrage: number;
  tyres: Pneu[];
  positions: PneuPosition[];
  total: number;
}

/**
 * Tyres fitted together: same montageId, or for older entries the same vehicle, day and order number.
 * Newest first.
 */
export function groupMontages(pneus: Pneu[]): Montage[] {
  const map = new Map<string, Pneu[]>();
  pneus.forEach((p) => {
    const key = p.montageId || `${p.vehiculeId}|${dayOf(p.dateMontage)}|${p.numeroCommande || ''}`;
    map.set(key, [...(map.get(key) || []), p]);
  });
  return [...map.entries()].map(([key, tyres]) => ({
    key,
    vehiculeId: tyres[0].vehiculeId,
    date: tyres[0].dateMontage,
    day: dayOf(tyres[0].dateMontage),
    kilometrage: tyres[0].kilometrageMontage,
    tyres: [...tyres].sort((a, b) => POSITIONS.indexOf(a.position) - POSITIONS.indexOf(b.position)),
    positions: POSITIONS.filter((pos) => tyres.some((t) => t.position === pos)),
    total: tyres.reduce((s, t) => s + tyreCost(t), 0),
  })).sort((a, b) => b.date.localeCompare(a.date));
}
