# Auth & Onboarding — Handoff pentru Terminal Main

## Status: Frontend COMPLET
Toate componentele auth/onboarding au fost auditate și fixate (17 issues + Gemini review fixes).

## Fișiere modificate (de comis)

### Fișiere existente modificate:
- `src/components/auth/RegisterForm.tsx` — account enumeration fix, alert shadcn, aria-label, optional chaining
- `src/components/auth/LoginForm.tsx` — useResendEmail hook, a11y toggle, inputMode, error clear, pr-10
- `src/components/auth/EmailConfirmationPending.tsx` — useResendEmail hook, redirect la login
- `src/components/auth/ProtectedRoute.tsx` — agent wait screen (refresh + signout), owner onboarding fix
- `src/pages/auth/ResetPasswordPage.tsx` — invite context, password complexity, signOut pe buton
- `src/pages/onboarding/OnboardingPage.tsx` — single DOM formCard, error differentiation, typography, a11y
- `src/components/onboarding/OnboardingStep1.tsx` — timer 1s, phone regex RO, alerts a11y, timeout cleanup, shouldValidate
- `src/components/onboarding/OnboardingStep2.tsx` — phone regex RO, rounded-md
- `src/components/onboarding/OnboardingStepper.tsx` — mobile overflow fix

### Fișier nou:
- `src/hooks/useResendEmail.ts` — hook partajat pt resend email + cooldown 60s

## Ce trebuie făcut de terminal main

### 1. Password complexity — Backend validation (IMPORTANT)
Frontend-ul validează acum: min 8 char + uppercase + lowercase + cifră + caracter special.
Dar Supabase by default acceptă orice parolă de 6+ caractere.

**Acțiune:** În Supabase Dashboard → Authentication → Policies, setează:
- Minimum password length: 8
- Sau adaugă un hook de pre-signup care validează complexitatea server-side

### 2. RegisterForm password complexity
RegisterForm.tsx acum are validare Zod pe password complexity (uppercase, lowercase, digit, special char).
ResetPasswordPage.tsx la fel.
LoginForm.tsx NU are complexity (corect — userii cu parole vechi trebuie să se poată loga).

**Verificare:** Testează signup cu parolă slabă → trebuie să apară erori specifice per criteriu.

### 3. Invite flow — context îmbunătățit
ResetPasswordPage.tsx detectează invite flow și arată "Bine ai venit pe Primkron CRM! Ai fost invitat...".
Dacă vrei să arăți NUMELE FIRMEI în mesajul de invitație, trebuie:
- Fie: adaugă `dealership_name` ca metadata în invite email template (Supabase Dashboard → Auth → Email Templates)
- Fie: adaugă un query param custom în invite URL-ul generat din Settings/TeamTab

### 4. Email confirmation — Supabase config
Verifică că email-ul de confirmare are redirect corect:
- Supabase Dashboard → Auth → URL Configuration → Redirect URLs
- Trebuie să includă: `http://localhost:8080`, `https://your-production-url.com`

### 5. 2FA (OPTIONAL — viitor)
Frontend-ul nu are 2FA implementat. Dacă se dorește:
- Supabase suportă TOTP via `supabase.auth.mfa.enroll()`
- Ar trebui adăugat în Settings → Profile tab
- ProtectedRoute ar trebui extins să verifice MFA factor

### 6. OAuth (OPTIONAL — viitor)
Dacă se doresc butoane Google/Microsoft login:
- Activează providerul în Supabase Dashboard → Auth → Providers
- Frontend: adaugă butoane în LoginForm cu `supabase.auth.signInWithOAuth()`

## Fixuri aplicate — rezumat

| Issue | Severitate | Status |
|-------|-----------|--------|
| Account enumeration (RegisterForm) | CRITICAL | FIXAT |
| Onboarding silent fail (OnboardingPage) | CRITICAL | FIXAT |
| Owner blocat din onboarding (ProtectedRoute) | CRITICAL | FIXAT |
| formCard duplicat în DOM (OnboardingPage) | CRITICAL | FIXAT |
| Email confirmation auto-refresh | HIGH | FIXAT (redirect la login) |
| Agent wait screen fără acțiuni | HIGH | FIXAT (refresh + signout) |
| Invite flow fără context | HIGH | FIXAT |
| Password complexity | HIGH | FIXAT (frontend) |
| Resend email duplicat | HIGH | FIXAT (hook partajat) |
| Password toggle a11y | MEDIUM | FIXAT |
| Alert styling inconsistent | MEDIUM | FIXAT |
| Mobile keyboard inputMode | MEDIUM | FIXAT |
| Timer 10x/sec → 1x/sec | MEDIUM | FIXAT |
| Phone regex permisiv | MEDIUM | FIXAT |
| Timeout leak CUI lookup | MEDIUM | FIXAT |
| Stale errors la schimb CUI | MEDIUM | FIXAT |
| shouldValidate pe Select/Checkbox | MEDIUM | FIXAT |
| Typography responsive | LOW | FIXAT |
| Loading spinners a11y | LOW | FIXAT |
| Stepper mobile overflow | LOW | FIXAT |
| signOut pe reset password button | WARNING | FIXAT |
| Optional chaining error messages | WARNING | FIXAT |
| useResendEmail strict mode | WARNING | FIXAT |
| Error clear on input change | WARNING | FIXAT |
| Password input pr-10 overlap | WARNING | FIXAT |
