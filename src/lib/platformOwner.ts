/**
 * PrimKron platform owners — the only accounts that may see links into PrimKron's
 * OWN infrastructure consoles (Vercel, Cloudflare, Stripe, Supabase, …). Other
 * saas_admin users (future co-admins) still get the live status board, but NOT
 * these console links.
 *
 * This is a UI-visibility gate, not a security boundary: the link targets are
 * public login pages, never secrets — each console enforces its own auth.
 */
export const PLATFORM_OWNER_EMAILS = ['stanoiloren20@gmail.com'];

export function isPlatformOwner(email?: string | null): boolean {
  return !!email && PLATFORM_OWNER_EMAILS.includes(email.trim().toLowerCase());
}
