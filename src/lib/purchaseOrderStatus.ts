/**
 * Public status of one purchase order (bon de commande), opened from the QR code printed on it.
 * Shared by the API (server) and the tests: only this order's status leaves the server.
 */

export interface PurchaseOrderStatus {
  number: string;
  date: string;
  deliveryDate: string | null;
  company: string | null;
  supplier: string | null;
  total: number;
  lines: { kind: string; brand: string; category: string; quantity: number }[];
  invoice: { received: boolean; ref: string | null; date: string | null };
  paid: boolean;
  paidAt: string | null;
}

type Line = {
  id?: string; bcNumber?: string; bcToken?: string; date?: string; deliveryDate?: string; company?: string;
  supplierId?: string; supplierName?: string; totalPrice?: number; kind?: string; brandId?: string; category?: string; quantity?: number;
  invoiceReceived?: boolean; invoiceRef?: string; invoiceDate?: string; status?: string; paidAt?: string;
};

export const isPurchaseOrderToken = (token: string) => /^[A-Za-z0-9]{16,40}$/.test(token);

/** `stored` is the saved dispatch store ({ state: {...}, version } or the state itself). */
export function purchaseOrderStatus(stored: unknown, token: string): PurchaseOrderStatus | null {
  if (!isPurchaseOrderToken(token)) return null;
  const root = (stored || {}) as { state?: Record<string, unknown> } & Record<string, unknown>;
  const data = (root.state || root) as { commandes?: Line[]; brands?: { id: string; name: string }[]; gazSuppliers?: { id: string; name: string }[] };
  const lines = (Array.isArray(data.commandes) ? data.commandes : []).filter((c) => c && c.bcToken === token);
  if (!lines.length) return null;
  const first = lines[0];
  const brands = Array.isArray(data.brands) ? data.brands : [];
  const suppliers = Array.isArray(data.gazSuppliers) ? data.gazSuppliers : [];
  return {
    number: first.bcNumber || first.id || '',
    date: first.date || '',
    deliveryDate: first.deliveryDate || null,
    company: first.company || null,
    supplier: suppliers.find((s) => s.id === first.supplierId)?.name || first.supplierName || first.supplierId || null,
    total: lines.reduce((sum, l) => sum + (Number(l.totalPrice) || 0), 0),
    lines: lines.map((l) => ({ kind: l.kind || 'gaz', brand: brands.find((b) => b.id === l.brandId)?.name || l.brandId || '', category: l.category || '', quantity: Number(l.quantity) || 0 })),
    invoice: { received: lines.every((l) => !!l.invoiceReceived), ref: first.invoiceRef || null, date: first.invoiceDate || null },
    paid: lines.every((l) => l.status === 'payé'),
    paidAt: first.paidAt || null,
  };
}
