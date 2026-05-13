import { useState } from 'react';
import logo from '@/assets/logos/logo-primkron.png';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { LoginForm } from './LoginForm';

/**
 * Split-screen login pattern cloned from Mobbin reference
 * https://mobbin.com/screens/d2e3fb23-922d-4b6a-9d65-fd9abf5570c6 —
 * form on the left, branded showcase panel on the right.
 *
 * The right panel currently uses CSS-only placeholder imagery (gradient
 * + floating card snippets that mimic CRM activity). User intent is to
 * swap these placeholders for real product/dealership photos in the
 * future, so the photo slot is intentionally kept self-contained
 * (one `<aside>` block — drop a `<img>` in or attach a CSS bg).
 *
 * Mobile (<lg) hides the right panel entirely and the form takes the
 * full viewport so it stays usable on phones.
 */
export const AuthPage = () => {
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  return (
    <div className="min-h-screen flex bg-background">
      {/* LEFT: form column */}
      <div className="flex w-full flex-col lg:w-1/2">
        <header className="flex items-center justify-between px-6 pt-6 lg:px-10 lg:pt-10">
          <img src={logo} alt="Primkron" className="h-10 w-auto" />
        </header>

        <main className="flex flex-1 flex-col justify-center px-6 pb-10 lg:px-10">
          <div className="mx-auto w-full max-w-sm space-y-6">
            {showForgotPassword ? (
              <>
                <div className="space-y-1.5">
                  <h1 className="text-2xl font-semibold tracking-tight">Resetează parola</h1>
                  <p className="text-sm text-muted-foreground">
                    Îți trimitem un link de resetare pe email.
                  </p>
                </div>
                <ForgotPasswordForm onBack={() => setShowForgotPassword(false)} />
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <h1 className="text-2xl font-semibold tracking-tight">Bine ai venit!</h1>
                  <p className="text-sm text-muted-foreground">
                    Autentifică-te pentru a accesa CRM-ul dealership-ului.
                  </p>
                </div>
                <LoginForm onForgotPassword={() => setShowForgotPassword(true)} />
              </>
            )}
          </div>
        </main>

        <footer className="px-6 pb-6 text-xs text-muted-foreground lg:px-10 lg:pb-8">
          <div className="mx-auto flex w-full max-w-sm items-center justify-between">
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

      {/* RIGHT: showcase panel — hidden on mobile. CSS-only placeholder
          (gradient + floating event cards) until real product photos
          land. */}
      <aside className="hidden lg:flex lg:w-1/2 relative overflow-hidden bg-gradient-to-br from-primary via-primary/85 to-orange-600">
        {/* Decorative blob */}
        <div
          aria-hidden
          className="absolute -top-32 -right-24 h-[480px] w-[480px] rounded-full bg-white/15 blur-3xl"
        />
        <div
          aria-hidden
          className="absolute -bottom-40 -left-20 h-[420px] w-[420px] rounded-full bg-orange-200/30 blur-3xl"
        />

        <div className="relative flex h-full w-full flex-col justify-between p-12">
          {/* Tagline */}
          <div className="max-w-md space-y-4">
            <h2 className="text-3xl font-semibold leading-tight text-white">
              Gestionează vânzările dealership-ului — într-un singur loc.
            </h2>
            <p className="text-base text-white/85">
              Lead-uri, vânzări, contracte și facturi e-Factura, sincronizate automat.
            </p>
          </div>

          {/* Floating CRM activity cards — placeholder for the real
              screenshots that will replace this section. */}
          <div className="relative h-[280px] w-full max-w-lg self-end">
            <div className="absolute right-0 top-0 w-72 rounded-xl border border-white/20 bg-white/95 p-4 shadow-2xl backdrop-blur">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <svg
                    aria-hidden="true"
                    role="presentation"
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">Vânzare livrată</p>
                  <p className="text-xs text-muted-foreground truncate">
                    Hyundai IONIQ 6 · Cristian Dumitrescu
                  </p>
                </div>
              </div>
            </div>

            <div className="absolute right-16 top-28 w-72 rounded-xl border border-white/20 bg-white/95 p-4 shadow-2xl backdrop-blur">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700">
                  <svg
                    aria-hidden="true"
                    role="presentation"
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">Factură ANAF trimisă</p>
                  <p className="text-xs text-muted-foreground truncate">
                    DRAFT-2b04d769 · 45.000 RON
                  </p>
                </div>
              </div>
            </div>

            <div className="absolute right-2 top-56 w-72 rounded-xl border border-white/20 bg-white/95 p-4 shadow-2xl backdrop-blur">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                  <svg
                    aria-hidden="true"
                    role="presentation"
                    xmlns="http://www.w3.org/2000/svg"
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M14 9V5a3 3 0 0 0-6 0v4" />
                    <rect x="4" y="9" width="16" height="11" rx="2" />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">Test drive programat</p>
                  <p className="text-xs text-muted-foreground truncate">
                    BMW 530d · Maria Ionescu · azi 16:00
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
