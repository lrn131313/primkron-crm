/**
 * Shared strong-password guidance shown under every password-creation
 * field (register, invite-accept / reset, set-password). Kept in one place
 * so the wording stays consistent across all auth surfaces.
 *
 * Mirrors the Supabase Auth policy: minimum length is enforced at 8 server
 * + client side; the rest is recommendation (leaked-password check is
 * Pro-only and not enabled, so guidance is the user-facing safeguard).
 */
export const PasswordHint = () => (
  <p className="text-xs text-muted-foreground">
    Minim 8 caractere. Pentru o parolă puternică, combină litere mari și mici, cifre și cel puțin un
    simbol. Evită parole uzuale sau refolosite.
  </p>
);
