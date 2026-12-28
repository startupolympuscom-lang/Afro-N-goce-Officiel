import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { postgresStorage } from '../lib/postgresStorage';
import {
  DEFAULT_COMPANIES, newId,
  type FactClient, type FactCompany, type FactDocument, type FactPayment, type FactProduct,
} from '../lib/facturing';

/** Afro Facturing data. Its own store: it never reads or writes the other tools' data. */
interface FacturingState {
  companies: FactCompany[];
  clients: FactClient[];
  products: FactProduct[];
  documents: FactDocument[];
  updateCompany: (id: string, patch: Partial<FactCompany>) => void;
  addClient: (data: Omit<FactClient, 'id' | 'createdAt'>) => FactClient;
  updateClient: (id: string, patch: Partial<FactClient>) => void;
  deleteClient: (id: string) => void;
  addProduct: (data: Omit<FactProduct, 'id'>) => FactProduct;
  updateProduct: (id: string, patch: Partial<FactProduct>) => void;
  deleteProduct: (id: string) => void;
  /** Inserts the document, or replaces the one with the same id. */
  saveDocument: (doc: FactDocument) => void;
  deleteDocument: (id: string) => void;
  addPayment: (docId: string, payment: Omit<FactPayment, 'id'>) => void;
  deletePayment: (docId: string, paymentId: string) => void;
}

export const useFacturingStore = create<FacturingState>()(
  persist(
    (set) => ({
      companies: DEFAULT_COMPANIES,
      clients: [],
      products: [],
      documents: [],
      updateCompany: (id, patch) => set((s) => ({ companies: s.companies.map((c) => (c.id === id ? { ...c, ...patch, id: c.id } : c)) })),
      addClient: (data) => {
        const client: FactClient = { ...data, id: newId('cli'), createdAt: new Date().toISOString() };
        set((s) => ({ clients: [...s.clients, client] }));
        return client;
      },
      updateClient: (id, patch) => set((s) => ({ clients: s.clients.map((c) => (c.id === id ? { ...c, ...patch, id: c.id } : c)) })),
      deleteClient: (id) => set((s) => ({ clients: s.clients.filter((c) => c.id !== id) })),
      addProduct: (data) => {
        const product: FactProduct = { ...data, id: newId('prd') };
        set((s) => ({ products: [...s.products, product] }));
        return product;
      },
      updateProduct: (id, patch) => set((s) => ({ products: s.products.map((p) => (p.id === id ? { ...p, ...patch, id: p.id } : p)) })),
      deleteProduct: (id) => set((s) => ({ products: s.products.filter((p) => p.id !== id) })),
      saveDocument: (doc) => set((s) => ({
        documents: s.documents.some((d) => d.id === doc.id) ? s.documents.map((d) => (d.id === doc.id ? doc : d)) : [...s.documents, doc],
      })),
      deleteDocument: (id) => set((s) => ({ documents: s.documents.filter((d) => d.id !== id) })),
      addPayment: (docId, payment) => set((s) => ({
        documents: s.documents.map((d) => (d.id === docId
          ? { ...d, payments: [...(d.payments || []), { ...payment, id: newId('pay') }], updatedAt: new Date().toISOString() } : d)),
      })),
      deletePayment: (docId, paymentId) => set((s) => ({
        documents: s.documents.map((d) => (d.id === docId
          ? { ...d, payments: (d.payments || []).filter((p) => p.id !== paymentId), updatedAt: new Date().toISOString() } : d)),
      })),
    }),
    {
      name: 'afro-facturing-storage',
      storage: createJSONStorage(() => postgresStorage),
      version: 1,
      partialize: (s) => ({ companies: s.companies, clients: s.clients, products: s.products, documents: s.documents }),
      // Always the three companies, with any field added since the data was saved.
      merge: (persisted, current) => {
        const p = (persisted || {}) as Partial<FacturingState>;
        return {
          ...current,
          ...p,
          companies: DEFAULT_COMPANIES.map((d) => ({ ...d, ...(p.companies || []).find((c) => c.id === d.id) })),
          clients: p.clients || [],
          products: p.products || [],
          documents: (p.documents || []).map((d) => ({ ...d, payments: d.payments || [] })),
        };
      },
    },
  ),
);

/** Session of Afro Facturing, separate from FleetOps and Afro Dispatch. Kept in this browser only. */
export interface FacturingUser { id: string; nom: string; prenom: string; email: string; role: string }
interface FacturingAuthState {
  user: FacturingUser | null;
  login: (user: FacturingUser) => void;
  logout: () => void;
}
export const useFacturingAuthStore = create<FacturingAuthState>()(
  persist(
    (set) => ({
      user: null,
      login: (user) => set({ user }),
      logout: () => set({ user: null }),
    }),
    { name: 'facturing-auth-storage' },
  ),
);

/** Roles allowed into Afro Facturing. */
export const FACTURING_ROLES = ['super_admin', 'admin', 'comptable'];
