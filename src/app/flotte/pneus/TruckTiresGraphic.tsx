import React from 'react';
import type { Pneu, PneuPosition } from '../../../stores/usePneuStore';
import { formatDate, formatKm, formatMAD } from '../../../lib/formatters';
import { DocBadges } from '../../../components/fleet/DocBadges';
import { POSITION_LABEL, POSITION_SHORT, tyreCost } from './montages';

/**
 * Top view of the truck. Wheels changed in the selected fitting (or on the filtered day) are highlighted;
 * clicking a wheel shows the tyre fitted there and its full history.
 */
export function TruckTiresGraphic({ pneus, highlight = [], highlightLabel, selectedPos, onSelectPos, supplierName }: {
  pneus: Pneu[];
  highlight?: PneuPosition[];
  highlightLabel?: string;
  selectedPos: PneuPosition | null;
  onSelectPos: (pos: PneuPosition | null) => void;
  supplierName: (id?: string) => string;
}) {
  const history = (pos: PneuPosition) => pneus.filter((p) => p.position === pos).sort((a, b) => b.dateMontage.localeCompare(a.dateMontage));

  const renderTire = (pos: PneuPosition) => {
    const latest = history(pos)[0];
    const isSelected = selectedPos === pos;
    const changed = highlight.includes(pos);
    return (
      <button type="button" onClick={() => onSelectPos(isSelected ? null : pos)} aria-pressed={isSelected}
        aria-label={`${POSITION_LABEL[pos]}${changed ? ', changé' : ''}${latest ? `, monté le ${formatDate(latest.dateMontage)}` : ', aucun montage'}`}
        className={`relative flex h-20 w-12 items-center justify-center rounded-md border-2 transition-all
          ${isSelected ? 'z-10 scale-105 border-primary bg-primary/20 shadow-lg shadow-primary/20' : changed ? 'border-warning bg-warning/15' : latest ? 'border-border-strong bg-surface hover:border-primary/50' : 'border-dashed border-border bg-surface-2/50 hover:border-primary/40'}`}>
        <span className="absolute -top-6 whitespace-nowrap text-[10px] font-medium text-text-muted">{POSITION_SHORT[pos]}</span>
        <span className="relative flex h-16 w-8 flex-col items-center justify-center overflow-hidden rounded border border-border-strong bg-surface-2">
          <span className="absolute inset-0 flex flex-col justify-between py-1 opacity-10">{[0, 1, 2, 3].map((i) => <span key={i} className="h-1 w-full bg-black" />)}</span>
          {latest && <span className="z-10 text-[10px] font-bold text-text-primary">{latest.usureActuelle}%</span>}
        </span>
        {changed && <span className="absolute -right-1.5 -top-1.5 h-3.5 w-3.5 rounded-full border-2 border-surface bg-warning" />}
      </button>
    );
  };

  const items = selectedPos ? history(selectedPos) : [];

  return (
    <div className="flex flex-col gap-6 rounded-xl border border-border bg-surface p-5 shadow-sm xl:flex-row">
      <div className="flex flex-1 flex-col items-center gap-3">
        <div className="relative mx-10 mt-6 flex h-[400px] w-[230px] justify-center rounded-b-lg rounded-t-3xl border-4 border-border-strong bg-surface-2/30 shadow-inner sm:w-[260px]">
          <div className="absolute top-0 h-full w-24 border-x-4 border-border-strong/50 bg-border/20" />
          <div className="absolute top-0 flex h-32 w-full justify-center rounded-t-2xl border-b-4 border-border-strong/50 bg-black/5">
            <div className="mt-4 h-16 w-32 rounded-t-xl border border-primary/20 bg-primary/10 sm:w-40" />
          </div>
          <div className="absolute top-20 h-3 w-[120%] bg-border-strong/50" />
          <div className="absolute -left-7 top-11">{renderTire('avant_gauche')}</div>
          <div className="absolute -right-7 top-11">{renderTire('avant_droit')}</div>
          <div className="absolute bottom-28 h-3 w-[140%] bg-border-strong/50" />
          <div className="absolute -left-10 bottom-16">{renderTire('arriere_gauche_ext')}</div>
          <div className="absolute bottom-16 left-3">{renderTire('arriere_gauche_int')}</div>
          <div className="absolute bottom-16 right-3">{renderTire('arriere_droit_int')}</div>
          <div className="absolute -right-10 bottom-16">{renderTire('arriere_droit_ext')}</div>
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 scale-75 opacity-90">{renderTire('secours')}</div>
        </div>
        <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-text-muted">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-warning" />{highlightLabel ? `Changé : ${highlightLabel}` : 'Changé'}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded border-2 border-dashed border-border" />Aucun montage</span>
          <span>% = usure</span>
        </div>
      </div>

      <div className="flex-[1.3] rounded-xl border border-border bg-surface-2/50 p-5">
        {selectedPos ? (
          <div className="flex h-full flex-col">
            <h3 className="mb-3 flex items-center gap-2 border-b border-border pb-3 text-base font-bold text-text-primary">
              <span className="inline-block h-3 w-3 rounded-full bg-primary" /> {POSITION_LABEL[selectedPos]}
              <span className="ml-auto text-xs font-medium text-text-muted">{items.length} montage(s)</span>
            </h3>
            <div className="max-h-[420px] flex-1 space-y-3 overflow-y-auto pr-1">
              {items.length === 0 ? <p className="mt-4 text-sm text-text-muted">Aucun pneu monté à cette position.</p> : items.map((p, i) => (
                <div key={p.id} className={`rounded-lg border p-4 ${i === 0 ? 'border-primary bg-surface shadow-sm' : 'border-border bg-surface/60'}`}>
                  {i === 0 && <span className="mb-2 inline-block rounded bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">Actuel</span>}
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-bold text-text-primary">{p.marque} {p.modele}</div>
                      <div className="text-xs text-text-secondary">{p.dimensions}</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-primary">{formatMAD(tyreCost(p))}</div>
                      <div className="text-xs text-text-muted">{formatDate(p.dateMontage)}</div>
                    </div>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 border-t border-border pt-3 text-sm">
                    <dt className="text-text-muted">Monté à</dt><dd className="text-right font-medium text-text-primary">{formatKm(p.kilometrageMontage)}</dd>
                    <dt className="text-text-muted">Usure</dt><dd className="text-right font-medium text-text-primary">{p.usureActuelle}%</dd>
                    <dt className="text-text-muted">Fournisseur</dt><dd className="text-right font-medium text-text-primary">{supplierName(p.fournisseurId) || '—'}</dd>
                  </dl>
                  <DocBadges docs={p.documents} className="mt-2" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="flex h-full min-h-[300px] flex-col items-center justify-center gap-3 px-6 text-center text-text-muted">
            <div className="flex h-14 w-14 items-center justify-center rounded-full border-2 border-dashed border-border"><div className="h-10 w-6 rounded border border-border bg-surface-2" /></div>
            <p>Cliquez sur une roue pour voir le pneu monté, son prix, son fournisseur et tout son historique.</p>
          </div>
        )}
      </div>
    </div>
  );
}
