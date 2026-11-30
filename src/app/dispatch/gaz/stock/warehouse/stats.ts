import { useMemo } from 'react';
import { useDispatchGazStore } from '../../../../../stores/useDispatchGazStore';
import { DISPATCH_COMPANIES, companyOf, type CompanyId } from '../../../../../lib/dispatchCompanies';
import {
  BOTTLE_STATES, CASE_CAPACITY, globalQuantity, placedTotals, sectionCompany, sectionGrid, stockKey,
  type StockCase, type StorageSection, type Warehouse,
} from '../../../../../lib/warehouse';

export interface SectionStats {
  section: StorageSection;
  cases: StockCase[];
  bottles: number;
  /** Bottles the existing cases can hold. */
  caseCapacity: number;
  /** Bottles the zone can hold once every place has a case. */
  capacity: number;
  slots: number;
  cols: number;
  rows: number;
  stacks: number;
  fill: number;
}

export function sectionStats(section: StorageSection, wh: Warehouse, allCases: StockCase[]): SectionStats {
  const g = sectionGrid(section, wh);
  const cases = allCases.filter((c) => c.sectionId === section.id);
  const bottles = cases.reduce((s, c) => s + c.quantity, 0);
  return { section, cases, bottles, caseCapacity: cases.length * CASE_CAPACITY, capacity: g.capacity, slots: g.slots, cols: g.cols, rows: g.rows, stacks: g.stacks, fill: g.capacity ? bottles / g.capacity : 0 };
}

/** Everything the warehouse views need, recomputed when the store changes. */
export function useWarehouse(warehouseId?: string) {
  const { warehouses, storageSections, stockCases, globalStock, brands } = useDispatchGazStore();
  return useMemo(() => {
    const warehouse = warehouses.find((w) => w.id === warehouseId);
    if (!warehouse) return null;
    const sections = storageSections.filter((s) => s.warehouseId === warehouse.id).sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
    const stats = sections.map((s) => sectionStats(s, warehouse, stockCases));
    const totals = stats.reduce((t, s) => ({ bottles: t.bottles + s.bottles, capacity: t.capacity + s.capacity, cases: t.cases + s.cases.length, slots: t.slots + s.slots }), { bottles: 0, capacity: 0, cases: 0, slots: 0 });

    // Companies that keep stock here (each zone belongs to one company).
    const present = new Set<CompanyId>(sections.map((s) => sectionCompany(s, warehouse)));
    if (!present.size && warehouse.company) present.add(companyOf(warehouse.company));
    const companies = DISPATCH_COMPANIES.map((c) => c.id).filter((c) => present.has(c));

    // Reconciliation with the global stock, company wide (a company can have several warehouses).
    const placed = placedTotals({ warehouses, storageSections, stockCases });
    const products = brands.flatMap((b) => b.categories.map((category) => ({ brandId: b.id, brandName: b.name, category })));
    const reconciliation = companies.flatMap((company) => products.flatMap((p) => BOTTLE_STATES.map((state) => {
      const global = globalQuantity(globalStock, company, p.brandId, p.category, state);
      const inCases = placed.get(stockKey(company, p.brandId, p.category, state)) || 0;
      return { ...p, company, state, global, inCases, outside: Math.max(0, global - inCases) };
    }))).filter((r) => r.global > 0 || r.inCases > 0);
    return { warehouse, sections, stats, totals, reconciliation, companies, fill: totals.capacity ? totals.bottles / totals.capacity : 0 };
  }, [warehouses, storageSections, stockCases, globalStock, brands, warehouseId]);
}

export const pctText = (f: number) => `${Math.round(f * 100)} %`;
