import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { FACTURING_ROLES, useFacturingAuthStore } from '../../../stores/useFacturingStore';
import { usePageMeta } from '../../../lib/seo';
import { FacturingMark } from '../layout';
import { btnPrimary, inputCls } from '../ui';

export default function FacturingLoginPage() {
  usePageMeta({ title: 'Connexion | Afro Facturing' });
  const user = useFacturingAuthStore((s) => s.user);
  const login = useFacturingAuthStore((s) => s.login);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
  const target = from?.pathname?.startsWith('/facturation') && from.pathname !== '/facturation/login' ? `${from.pathname}${from.search || ''}` : '/facturation';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => { if (user) navigate(target, { replace: true }); }, [user, navigate, target]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || 'Email ou mot de passe incorrect'); return; }
      if (!FACTURING_ROLES.includes(data.role)) { setError('Accès réservé aux administrateurs et à la comptabilité.'); return; }
      login({ id: String(data.id), nom: data.nom || '', prenom: data.prenom || '', email: data.email || email, role: data.role });
    } catch {
      setError('Connexion impossible. Vérifiez votre réseau et réessayez.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 px-4">
      <div className="mx-auto w-full max-w-sm pt-6">
        <Link to="/afro-digital" className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"><ArrowLeft className="h-4 w-4" /> Portail digital</Link>
      </div>
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center pb-24">
        <FacturingMark className="mb-6" />
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Connexion</h1>
        <p className="mt-1 text-sm text-slate-500">Devis, bons de commande, bons de livraison et factures.</p>
        <form onSubmit={submit} className="mt-6 space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <div>
            <label htmlFor="f-email" className="mb-1 block text-sm font-medium text-slate-700">Email</label>
            <input id="f-email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label htmlFor="f-password" className="mb-1 block text-sm font-medium text-slate-700">Mot de passe</label>
            <div className="relative">
              <input id="f-password" type={show ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={`${inputCls} pr-10`} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'} className="absolute right-1 top-1 rounded-md p-2 text-slate-500 hover:text-slate-900">
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button type="submit" disabled={loading} className={`${btnPrimary} w-full`}>{loading ? 'Connexion…' : 'Se connecter'}</button>
        </form>
      </div>
    </div>
  );
}
