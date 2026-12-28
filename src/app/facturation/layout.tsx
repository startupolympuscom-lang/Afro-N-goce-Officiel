import React from 'react';
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Receipt } from 'lucide-react';
import { useFacturingAuthStore } from '../../stores/useFacturingStore';
import { useFacturingHydrated } from './ui';

const NAV = [
  { to: '/facturation', label: 'Documents', end: true },
  { to: '/facturation/clients', label: 'Clients' },
  { to: '/facturation/produits', label: 'Produits' },
  { to: '/facturation/societes', label: 'Sociétés' },
];

export function FacturingMark({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600 text-white"><Receipt className="h-4 w-4" /></span>
      <span className="text-[15px] font-semibold tracking-tight text-slate-900">Afro Facturing</span>
    </span>
  );
}

export default function FacturingLayout() {
  const user = useFacturingAuthStore((s) => s.user);
  const logout = useFacturingAuthStore((s) => s.logout);
  const location = useLocation();
  const navigate = useNavigate();
  const hydrated = useFacturingHydrated();

  if (!user) return <Navigate to="/facturation/login" state={{ from: location }} replace />;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4">
          <Link to="/facturation" aria-label="Afro Facturing, accueil"><FacturingMark /></Link>
          <nav className="hidden items-center gap-1 md:flex" aria-label="Afro Facturing">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.end}
                className={({ isActive }) => `rounded-lg px-3 py-1.5 text-sm font-medium ${isActive ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:text-slate-900'}`}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-sm text-slate-600 sm:inline">{[user.prenom, user.nom].filter(Boolean).join(' ') || user.email}</span>
            <button type="button" onClick={() => { logout(); navigate('/facturation/login'); }} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900" aria-label="Se déconnecter" title="Se déconnecter">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-slate-100 px-3 py-1.5 md:hidden" aria-label="Afro Facturing (mobile)">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}
              className={({ isActive }) => `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${isActive ? 'bg-slate-100 text-slate-900' : 'text-slate-600'}`}>
              {n.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        {hydrated ? <Outlet /> : <p className="py-20 text-center text-sm text-slate-500" role="status">Chargement…</p>}
      </main>
    </div>
  );
}
