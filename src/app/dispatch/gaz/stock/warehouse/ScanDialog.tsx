import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, CameraOff, Minus, Plus, ScanBarcode } from 'lucide-react';
import { toast } from 'sonner';
import { useDispatchGazStore } from '../../../../../stores/useDispatchGazStore';
import { companyOf, getCompany } from '../../../../../lib/dispatchCompanies';
import { CASE_CAPACITY, STATE_LABEL, caseIndex, fillColor, globalQuantity, placedTotals, positionLabel } from '../../../../../lib/warehouse';
import { Modal, NumberField, Segmented, buttonPrimary, buttonSecondary, inputClass, nf } from '../../../../../components/dispatch/DispatchUI';
import { BarcodeSvg } from './barcode';

type Action = 'add' | 'remove';
type Destination = 'out' | 'stay';

/** Camera scanning with html5-qrcode (Code 128 and QR), loaded only when the camera is used. */
function CameraScanner({ onCode }: { onCode: (code: string) => void }) {
  const cb = useRef(onCode);
  cb.current = onCode;
  const [error, setError] = useState('');
  useEffect(() => {
    let scanner: { stop: () => Promise<void>; clear: () => void; isScanning?: boolean } | null = null;
    let cancelled = false;
    (async () => {
      try {
        const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
        if (cancelled) return;
        const s = new Html5Qrcode('case-camera', {
          verbose: false,
          formatsToSupport: [Html5QrcodeSupportedFormats.CODE_128, Html5QrcodeSupportedFormats.QR_CODE],
          useBarCodeDetectorIfSupported: true,
        });
        scanner = s;
        let last = '';
        await s.start({ facingMode: 'environment' }, { fps: 10, qrbox: { width: 260, height: 110 } }, (text) => {
          const code = text.trim();
          if (code && code !== last) { last = code; cb.current(code); }
        }, () => {});
        if (cancelled) await s.stop().catch(() => {});
      } catch {
        if (!cancelled) setError("La caméra n'est pas disponible. Utilisez une douchette ou tapez le code.");
      }
    })();
    return () => {
      cancelled = true;
      if (scanner) scanner.stop().catch(() => {}).finally(() => { try { scanner?.clear(); } catch { /* already cleared */ } });
    };
  }, []);
  return (
    <div className="overflow-hidden rounded-xl bg-slate-900">
      <div id="case-camera" className="w-full" />
      {error && <p className="px-4 py-6 text-center text-sm text-slate-200">{error}</p>}
    </div>
  );
}

export default function ScanDialog({ initialCaseId, onClose }: { initialCaseId?: string; onClose: () => void }) {
  const store = useDispatchGazStore();
  const { stockCases, brands, globalStock, moveCaseBottles } = store;
  const [caseId, setCaseId] = useState(initialCaseId || '');
  const [code, setCode] = useState('');
  const [camera, setCamera] = useState(false);
  const [action, setAction] = useState<Action>('add');
  const [qty, setQty] = useState(0);
  const [destination, setDestination] = useState<Destination>('out');
  const inputRef = useRef<HTMLInputElement>(null);

  const index = useMemo(() => caseIndex(store), [store.warehouses, store.storageSections]); // eslint-disable-line react-hooks/exhaustive-deps
  const current = stockCases.find((c) => c.id === caseId);
  const info = current ? index.get(current.sectionId) : undefined;

  const lookup = (raw: string) => {
    const wanted = raw.trim().toUpperCase();
    if (!wanted) return;
    const found = stockCases.find((c) => c.barcode.toUpperCase() === wanted);
    if (!found) { toast.error(`Code ${raw.trim()} inconnu : ce n'est pas un casier enregistré.`); return; }
    setCaseId(found.id); setCode(''); setQty(0); setAction('add'); setCamera(false);
  };

  const brandName = (id: string) => brands.find((b) => b.id === id)?.name || id;
  const company = info ? companyOf(info.warehouse.company) : undefined;
  const global = info && company ? globalQuantity(globalStock, company, info.section.brandId, info.section.category, info.section.state) : 0;
  const placed = info ? placedTotals(store).get(info.key) || 0 : 0;
  const outside = Math.max(0, global - placed);
  const max = current ? (action === 'add' ? CASE_CAPACITY - current.quantity : current.quantity) : 0;
  const n = Math.min(Math.max(0, qty), max);
  const fromOutside = action === 'add' ? Math.min(n, outside) : 0;
  const entering = action === 'add' ? n - fromOutside : 0;
  const globalAfter = action === 'add' ? global + entering : destination === 'out' ? global - n : global;

  const submit = () => {
    if (!current || n <= 0) return;
    const r = moveCaseBottles(current.id, action === 'add' ? n : -n, destination === 'out');
    if (!r.ok) { toast.error(r.message); return; }
    toast.success(action === 'add' ? `+${n} dans le casier ${current.barcode}.` : `−${n} retirées du casier ${current.barcode}.`, {
      description: r.globalDelta ? `Stock global ${r.globalDelta > 0 ? '+' : ''}${r.globalDelta}.` : 'Stock global inchangé.',
    });
    setQty(0);
    setTimeout(() => inputRef.current?.focus(), 50);
  };

  return (
    <Modal title="Scanner un casier" subtitle="Douchette, caméra ou saisie du code imprimé sur l'étiquette." onClose={onClose} size="lg"
      footer={current ? <>
        <button type="button" className={buttonSecondary} onClick={onClose}>Fermer</button>
        <button type="button" className={buttonPrimary} onClick={submit} disabled={n <= 0}>{action === 'add' ? `Ajouter ${n || ''}` : `Retirer ${n || ''}`}</button>
      </> : undefined}>
      <div className="space-y-4 p-5">
        <form onSubmit={(e) => { e.preventDefault(); lookup(code); }} className="flex flex-wrap gap-2">
          <span className="relative min-w-0 flex-1 basis-full sm:basis-auto">
            <ScanBarcode className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <input ref={inputRef} autoFocus={!initialCaseId} value={code} onChange={(e) => setCode(e.target.value)} placeholder={current ? 'Scanner un autre casier' : 'Scannez ou tapez le code, ex : AFR-7K2Q9X'}
              aria-label="Code-barres du casier" className={`${inputClass} w-full pl-8 font-mono uppercase`} />
          </span>
          <button type="submit" className={buttonSecondary} disabled={!code.trim()}>Ouvrir</button>
          <button type="button" className={buttonSecondary} onClick={() => setCamera((v) => !v)} aria-pressed={camera}>
            {camera ? <><CameraOff className="h-4 w-4" /> Arrêter</> : <><Camera className="h-4 w-4" /> Caméra</>}
          </button>
        </form>
        {camera && <CameraScanner onCode={lookup} />}

        {!current && !camera && (
          <p className="rounded-lg bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            Scannez l'étiquette collée sur le casier pour voir son contenu, puis ajoutez ou retirez des bouteilles.
          </p>
        )}

        {current && !info && <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">Ce casier n'est plus rattaché à une zone de stockage.</p>}

        {current && info && company && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start gap-4 rounded-xl ring-1 ring-slate-200 p-4">
              <BarcodeSvg value={current.barcode} height={36} className="h-14 w-40 shrink-0" />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-semibold text-slate-900">{brandName(info.section.brandId)} {info.section.category} · {STATE_LABEL[info.section.state]}</p>
                <p className="text-slate-500">{getCompany(company).name} · {info.warehouse.name}</p>
                <p className="text-slate-500">{positionLabel(info.section, current)}</p>
              </div>
              <div className="text-right">
                <p className="text-3xl font-bold tabular-nums text-slate-900">{current.quantity}<span className="text-base font-medium text-slate-400"> / {CASE_CAPACITY}</span></p>
                <div className="mt-1 h-2 w-32 overflow-hidden rounded-full bg-slate-100"><div className="h-full" style={{ width: `${(current.quantity / CASE_CAPACITY) * 100}%`, backgroundColor: fillColor(info.section.state, 1) }} /></div>
              </div>
            </div>

            <Segmented<Action> label="Opération" value={action} onChange={(a) => { setAction(a); setQty(0); }}
              options={[{ id: 'add', label: 'Ajouter des bouteilles' }, { id: 'remove', label: 'Retirer des bouteilles' }]} />

            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className={buttonSecondary} onClick={() => setQty((q) => Math.max(0, q - 1))} aria-label="Moins un"><Minus className="h-4 w-4" /></button>
              <NumberField value={qty || ''} max={max} placeholder="0" onChange={(v) => setQty(Math.max(0, Math.round(v)))} aria-label="Nombre de bouteilles" className="w-24 text-center text-base" />
              <button type="button" className={buttonSecondary} onClick={() => setQty((q) => Math.min(max, q + 1))} aria-label="Plus un"><Plus className="h-4 w-4" /></button>
              <button type="button" className={buttonSecondary} onClick={() => setQty(max)} disabled={max === 0}>{action === 'add' ? `Remplir (+${max})` : `Vider (−${max})`}</button>
              {qty > max && <span className="text-xs text-red-600">maximum {max}</span>}
            </div>

            {action === 'remove' && (
              <div>
                <p className="mb-1 text-xs font-medium text-slate-500">Les bouteilles retirées</p>
                <Segmented<Destination> label="Destination" value={destination} onChange={setDestination}
                  options={[{ id: 'out', label: 'Quittent le dépôt' }, { id: 'stay', label: 'Restent au dépôt (hors casier)' }]} />
              </div>
            )}

            <div className="rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-700">
              {n <= 0 ? <span>Stock global {STATE_LABEL[info.section.state]} {getCompany(company).short} {brandName(info.section.brandId)} {info.section.category} : <strong>{nf(global)}</strong>, dont {nf(placed)} en casiers et {nf(outside)} hors casiers.</span>
                : action === 'add' ? <>
                  {fromOutside > 0 && <p>{nf(fromOutside)} bouteille(s) déjà au dépôt (hors casiers) rangée(s) dans ce casier.</p>}
                  {entering > 0 && <p>{nf(entering)} nouvelle(s) bouteille(s) entrent dans le stock.</p>}
                  <p className="mt-1 font-medium text-slate-900">Stock global : {nf(global)} → {nf(globalAfter)}</p>
                </> : <>
                  <p className="font-medium text-slate-900">{destination === 'out' ? `Stock global : ${nf(global)} → ${nf(globalAfter)}` : `Stock global inchangé (${nf(global)}) : ${nf(n)} bouteille(s) à ranger ailleurs.`}</p>
                  {destination === 'out' && <p className="mt-1 text-xs text-slate-500">Pour un chargement chauffeur ou le comptoir, utilisez plutôt « Charger un chauffeur » ou « Alimenter le comptoir » : les casiers sont mis à jour automatiquement.</p>}
                </>}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
