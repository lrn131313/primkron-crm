import { useState } from 'react';
import logo from '@/assets/logos/logo-primkron.png';
import { appUrl } from '@/lib/adminHost';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { LoginForm } from './LoginForm';

/**
 * Admin-specific login page. Rendered only on `admin.primkron.ro` (or
 * `admin.localhost` in dev). Stripped of dealer marketing chrome on
 * purpose — staff land here from the Cloudflare Access challenge, the
 * surface is unmistakable; no security badges, no audit-log copy, no
 * footer. The actual form/auth logic is identical to the dealer flow
 * (reuses LoginForm + ForgotPasswordForm; `variant="admin"` only drops the
 * dealer-staff footer copy — intrarea e e-mail + parolă în ambele cazuri).
 */
export const AdminAuthPage = () => {
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <header className="flex items-center justify-between px-6 pt-6 lg:px-10 lg:pt-8">
        <img src={logo} alt="Primkron" className="h-14 w-auto" />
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
                <div className="mb-6 space-y-1.5">
                  <h1 className="text-2xl font-semibold tracking-tight">Admin Primkron</h1>
                  <p className="text-sm text-muted-foreground">
                    Acces restrâns. Doar pentru echipa SaaS Primkron.
                  </p>
                </div>
                <LoginForm variant="admin" onForgotPassword={() => setShowForgotPassword(true)} />
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};
