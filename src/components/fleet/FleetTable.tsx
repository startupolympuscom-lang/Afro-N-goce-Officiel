import React from 'react';
import { Truck } from 'lucide-react';

/** One look for the FleetOps tables (Carburant, Maintenance, Rapports…). */
export const FT = {
  wrap: 'overflow-hidden rounded-xl border border-border bg-surface shadow-sm',
  table: 'w-full text-left text-sm',
  head: 'border-b border-border bg-surface-2 text-xs font-semibold uppercase tracking-wide text-text-muted',
  th: 'px-3 py-3 font-semibold sm:px-4',
  body: 'divide-y divide-border',
  row: 'transition-colors hover:bg-surface-2/50',
  td: 'px-3 py-3 align-middle sm:px-4',
  num: 'whitespace-nowrap text-right tabular-nums',
};

/** Vehicle cell: icon, registration, and a second line (model, park…). */
export function VehicleCell({ immatriculation, sub, icon: Icon = Truck, tone = 'bg-primary/10 text-primary' }: {
  immatriculation?: string;
  sub?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: string;
}) {
  return (
    <div className="flex items-center gap-3">
      <div className={`hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg sm:flex ${tone}`}><Icon className="h-4 w-4" /></div>
      <div className="min-w-0">
        <div className="whitespace-nowrap font-bold text-text-primary">{immatriculation || '—'}</div>
        {sub && <div className="truncate text-xs text-text-secondary">{sub}</div>}
      </div>
    </div>
  );
}
