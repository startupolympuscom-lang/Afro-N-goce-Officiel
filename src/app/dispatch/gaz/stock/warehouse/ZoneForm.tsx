import React, { useState } from 'react';
import { toast } from 'sonner';
import { nanoid } from 'nanoid';
import { useDispatchGazStore, type GazBrand } from '../../../../../stores/useDispatchGazStore';
import { DISPATCH_COMPANIES, DEFAULT_COMPANY, type CompanyId } from '../../../../../lib/dispatchCompanies';
import {
  BOTTLE_STATES, CASE_CAPACITY, MAX_STACK, STATE_TITLE, nextSectionName, sectionGrid, type BottleState, type Rect, type StorageSection,
} from '../../../../../lib/warehouse';
import { Segmented, buttonPrimary, buttonSecondary, inputClass, nf } from '../../../../../components/dispatch/DispatchUI';
import { useWarehouse } from './stats';

export interface ZoneDefaults { company: CompanyId; state: BottleState; productKey: string; stackHeight: number }

const KEY = 'afro-dispatch-zone-defaults';
/** Last values used to create a zone, so drawing several zones in a row is quick. */
export function getZoneDefaults(brands: GazBrand[]): ZoneDefaults {
  let saved: Partial<ZoneDefaults> = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* storage unavailable */ }
  const products = brands.flatMap((b) => b.categories.map((c) => `${b.id}|${c}`));
  return {
    company: DISPATCH_COMPANIES.some((c) => c.id === saved.company) ? saved.company! : DEFAULT_COMPANY,
    state: BOTTLE_STATES.includes(saved.state as BottleState) ? saved.state! : 'full',
    productKey: saved.productKey && products.includes(saved.productKey) ? saved.productKey : products[0] || '',
    stackHeight: saved.stackHeight && saved.stackHeight >= 1 && saved.stackHeight <= MAX_STACK ? saved.stackHeight : MAX_STACK,
  };
}
export function saveZoneDefaults(d: ZoneDefaults) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage unavailable */ }
}

/** Company, state, product and stacking of a zone: the shared fields of the map and plan editors. */
export function ZoneFields({ value, onChange, disabled }: { value: ZoneDefaults; onChange: (v: ZoneDefaults) => void; disabled?: boolean }) {
  const brands = useDispatchGazStore((s) => s.brands);
  const products = brands.flatMap((b) => b.categories.map((c) => ({ key: `${b.id}|${c}`, label: `${b.name} ${c}` })));
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1 text-xs font-medium text-slate-500">Société</p>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Société de la zone">
          {DISPATCH_COMPANIES.map((c) => (
            <button key={c.id} type="button" role="radio" aria-checked={value.company === c.id} disabled={disabled} onClick={() => onChange({ ...value, company: c.id })}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium ring-1 disabled:opacity-50 ${value.company === c.id ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-700 ring-slate-200 hover:ring-slate-400'}`}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />{c.name}
            </button>
          ))}
        </div>
      </div>
      <div>
        <p className="mb-1 text-xs font-medium text-slate-500">Bouteilles</p>
        <Segmented<BottleState> label="État des bouteilles" value={value.state} onChange={(state) => !disabled && onChange({ ...value, state })}
          options={BOTTLE_STATES.map((s) => ({ id: s, label: STATE_TITLE[s] }))} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-xs font-medium text-slate-500">Produit
          <select value={value.productKey} disabled={disabled} onChange={(e) => onChange({ ...value, productKey: e.target.value })} className={`${inputClass} mt-1 block w-full`}>
            {products.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
          </select>
        </label>
        <label className="block text-xs font-medium text-slate-500">Casiers empilés
          <select value={value.stackHeight} onChange={(e) => onChange({ ...value, stackHeight: Number(e.target.value) })} className={`${inputClass} mt-1 block w-full`}>
            {Array.from({ length: MAX_STACK }, (_, i) => i + 1).map((h) => <option key={h} value={h}>{h}</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}

/** Form shown after drawing a new box: what the zone is for, then "Créer la zone". */
export default function NewZoneForm({ warehouseId, rect, onCancel, onCreated }: { warehouseId: string; rect: Rect; onCancel: () => void; onCreated: (sectionId: string) => void }) {
  const data = useWarehouse(warehouseId);
  const { brands, addStorageSection } = useDispatchGazStore();
  const [value, setValue] = useState(() => getZoneDefaults(brands));
  if (!data) return null;
  const grid = sectionGrid({ ...rect, stackHeight: value.stackHeight }, data.warehouse);
  const create = () => {
    if (!value.productKey) { toast.error('Ajoutez d’abord une marque dans Paramètres GPL.'); return; }
    const [brandId, category] = value.productKey.split('|');
    const section: StorageSection = {
      id: nanoid(), warehouseId, name: nextSectionName(data.sections.map((s) => s.name)), company: value.company,
      brandId, category, state: value.state, ...rect, stackHeight: value.stackHeight,
    };
    addStorageSection(section);
    saveZoneDefaults(value);
    toast.success(`Zone ${section.name} créée. Ajoutez maintenant ses casiers.`);
    onCreated(section.id);
  };
  return (
    <div className="space-y-4 rounded-xl bg-white p-4 ring-2 ring-blue-500">
      <div>
        <p className="text-base font-semibold text-slate-900">Nouvelle zone</p>
        <p className="text-sm text-slate-500">{rect.w.toLocaleString('fr-FR')} m × {rect.h.toLocaleString('fr-FR')} m · {grid.cols} × {grid.rows} piles de {value.stackHeight} casiers · {nf(grid.capacity)} bouteilles ({CASE_CAPACITY} par casier)</p>
      </div>
      <ZoneFields value={value} onChange={setValue} />
      <div className="flex justify-end gap-2">
        <button type="button" className={buttonSecondary} onClick={onCancel}>Annuler</button>
        <button type="button" className={buttonPrimary} onClick={create}>Créer la zone</button>
      </div>
    </div>
  );
}
