import { Fingerprint, ScrollText, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import logo from '@/assets/logos/logo-primkron.png';
import { appUrl } from '@/lib/adminHost';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { LoginForm } from './LoginForm';

/**
 * Admin-specific login page. Rendered only on `admin.primkron.ro` (or
 * `admin.localhost` in dev). Visually distinct from the dealer AuthPage so
 * staff know they are on the restricted surface — single column, no
 * marketing showcase, security-themed copy. The actual form/auth logic is
 * identical to the dealer flow (reuses LoginForm + ForgotPasswordForm).
 */
export const AdminAuthPage = () => {
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <header className="flex items-center justify-between px-6 pt-6 lg:px-10 lg:pt-8">
        <div className="flex items-center gap-3">
          <img src={logo} alt="Primkron" className="h-9 w-auto" />
          <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-100 dark:bg-slate-100 dark:text-slate-900">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            Admin
          </span>
        </div>
        <a
          href={appUrl('/')}
          className="text-xs text-muted-foreground hover:text-foreground transition-colors"
        >
          Mergi la CRM dealer →
        </a>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 pb-10 lg:px-10">
        <div className="w-full max-w-md">
          <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900">
            {showForgotPassword ? (
              <>
                <div className="mb-6 space-y-1.5">
                  <h1 className="text-2xl font-semibold tracking-tight">Resetează parola</h1>
                  <p className="text-sm text-muted-foreground">
                    Îți trimitem un link de resetare pe email.
                  </p>
                </div>
                <ForgotPasswordForm onBack={() => setShowForgotPassword(false)} />
              </>
            ) : (
              <>
                <div className="mb-5 space-y-1.5">
                  <h1 className="text-2xl font-semibold tracking-tight">Admin Primkron</h1>
                  <p className="text-sm text-muted-foreground">
                    Acces restrâns. Doar pentru echipa SaaS Primkron.
                  </p>
                </div>
                <div className="mb-6 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    Captcha
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Fingerprint className="h-3 w-3" aria-hidden="true" />
                    2FA obligatoriu
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <ScrollText className="h-3 w-3" aria-hidden="true" />
                    Audit log
                  </span>
                </div>
                <LoginForm variant="admin" onForgotPassword={() => setShowForgotPassword(true)} />
              </>
            )}
          </div>

          <p className="mt-6 text-center text-xs text-muted-foreground">
            Toate acțiunile sunt înregistrate în jurnalul de audit.
          </p>
        </div>
      </main>

      <footer className="px-6 pb-6 text-xs text-muted-foreground lg:px-10 lg:pb-8">
        <div className="mx-auto flex w-full max-w-md items-center justify-between">
          <span>© 2026 Primkron</span>
          <div className="flex items-center gap-4">
            <a href="/termeni" className="hover:text-foreground transition-colors">
              Termeni
            </a>
            <a href="/confidentialitate" className="hover:text-foreground transition-colors">
              Confidențialitate
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
