import type { Session, User } from '@supabase/supabase-js';
import {
  createContext,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useDealershipRealtime } from '@/hooks/useDealershipRealtime';
import { reseteazaCeasulSesiunii, useExpirareSesiune } from '@/hooks/useExpirareSesiune';
import { useSesiuneImpartita } from '@/hooks/useSesiuneImpartita';
import { authReady, supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { scrieMotivulDelogarii } from '@/lib/motivDelogare';

type AppRole = Database['public']['Enums']['app_role'];

interface Profile {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  full_name: string;
  avatar_url: string | null;
  phone: string | null;
  position: string | null;
  dealership_id: string | null;
  is_active: boolean | null;
  created_at: string | null;
  last_login: string | null;
  email_signature: string | null;
  notification_preferences: Database['public']['Tables']['profiles']['Row']['notification_preferences'];
}

interface AuthContextType {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: AppRole | null;
  dealershipId: string | null;
  isLoading: boolean;
  isEmailConfirmed: boolean;
  mfaRequired: boolean;
  setMfaRequired: (required: boolean) => void;
  signIn: (
    email: string,
    password: string,
    captchaToken?: string
  ) => Promise<{ error: Error | null }>;
  signUp: (
    email: string,
    password: string,
    captchaToken?: string
  ) => Promise<{ data: unknown; error: Error | null }>;
  signOut: () => Promise<void>;
  resendConfirmation: (email: string) => Promise<{ error: Error | null }>;
  refreshProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextType | null>(null);

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [mfaRequired, setMfaRequired] = useState(false);
  const initialLoadComplete = useRef(false);
  const latestUserIdRef = useRef<string | null>(null);

  const updateLastLogin = async (userId: string) => {
    try {
      await supabase
        .from('profiles')
        .update({ last_login: new Date().toISOString() })
        .eq('id', userId);
    } catch (error) {
      console.error('Error updating last_login:', error);
    }
  };

  const fetchUserData = async (
    userId: string,
    shouldUpdateLastLogin = false,
    userCreatedAt?: string,
    providerFromEvent?: string,
    sessionUser?: User | null
  ): Promise<boolean> => {
    try {
      // Fetch profile
      let { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .single();

      if (profileError) {
        if (profileError.code === 'PGRST116') {
          // Profile not found — check if this is an OAuth user without an account
          const isOAuth = providerFromEvent != null && providerFromEvent !== 'email';

          if (isOAuth) {
            // OAuth user without profile = no account in our system
            console.error('OAuth user has no account — signing out');
            await supabase.auth.signOut();
            window.dispatchEvent(new CustomEvent('oauth-no-account'));
            return false;
          }

          // Email/password: only allow new user flow if account was created recently (< 5 min),
          // if user was invited via admin invite (metadata.invited = true), or if this is a
          // self-serve signup awaiting tenant provisioning (SSO 2026-07-18): billing state is
          // read from app_metadata ONLY — service-role-written by the site's Stripe webhook;
          // user_metadata would be forgeable via auth.updateUser.
          // This prevents an existing user whose profile was deleted from re-entering signup flow
          if (userCreatedAt) {
            const isInvitedUser =
              sessionUser?.app_metadata?.invited === true ||
              sessionUser?.user_metadata?.invited === true;
            const billingStatus = sessionUser?.app_metadata?.subscription_status as
              | string
              | undefined;
            const isProvisioningPending =
              billingStatus === 'active' || billingStatus === 'trialing';
            const createdAt = new Date(userCreatedAt).getTime();
            const fiveMinutesAgo = Date.now() - 5 * 60 * 1000;
            if (createdAt < fiveMinutesAgo && !isInvitedUser && !isProvisioningPending) {
              console.error('Existing user has no profile — signing out for safety');
              await supabase.auth.signOut();
              return false;
            }
          }
          console.log('Profile not found - new user, will be set up via Index.tsx');
          setProfile(null);
          setRole(null);
          return true; // Continue to Index.tsx which handles the setup flow
        }
        console.error('Error fetching profile:', profileError);
        // Retry once after 1 second for transient errors
        await new Promise((resolve) => setTimeout(resolve, 1000));
        const { data: retryData, error: retryError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .single();
        if (retryError) {
          console.error('Profile fetch retry failed:', retryError);
          return false;
        }
        profileData = retryData;
      }

      // Check if user is deactivated
      if (profileData.is_active === false) {
        console.log('User account is deactivated, signing out...');
        await supabase.auth.signOut();
        setUser(null);
        setSession(null);
        setProfile(null);
        setRole(null);
        // Dispatch event so LoginForm can show the message
        window.dispatchEvent(new CustomEvent('account-deactivated'));
        return false;
      }

      // Update last_login if this is a fresh sign in
      if (shouldUpdateLastLogin) {
        await updateLastLogin(userId);
      }

      // Stale-request guard: don't update state if user changed while fetching
      if (latestUserIdRef.current !== userId) return false;
      setProfile(profileData as unknown as Profile);

      // Fetch role from user_roles table (prefer saas_admin if user has multiple roles)
      const { data: rolesData, error: roleError } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', userId);

      if (roleError) {
        console.error('Error fetching role:', roleError);
        return false;
      }

      // Deterministic role priority: saas_admin > owner > agent
      const roles = rolesData?.map((r) => r.role) || [];
      const rolePriority = ['saas_admin', 'owner', 'agent'] as const;
      const userRole = rolePriority.find((r) => roles.includes(r)) || null;
      // Stale-request guard: don't update state if user changed while fetching
      if (latestUserIdRef.current !== userId) return false;
      setRole(userRole);
      return true;
    } catch (error) {
      console.error('Error fetching user data:', error);
      return false;
    }
  };

  useEffect(() => {
    let latestUserId: string | null = null;
    let fetchInFlight = false;
    let silentRetryCount = 0;
    const MAX_SILENT_RETRIES = 3;
    let cancelled = false;
    let subscription: { unsubscribe: () => void } | null = null;

    // Subscribe only AFTER the one-time localStorage->cookie session migration
    // (SSO 2026-07-18): its setSession fires SIGNED_IN at module-load time,
    // which a later subscriber would MISS (observed: user stuck on the login
    // page with a valid session). Post-migration subscribers get the session
    // via supabase-js's per-subscriber INITIAL_SESSION replay - race-free.
    authReady.then(() => {
      if (cancelled) return;
      ({
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event, session) => {
        // Pass-through events: the Supabase client has already applied the
        // new session internally; we do NOT update any React state. New
        // object refs for session/user cascade re-renders through the whole
        // tree which:
        //  - unmounts active forms (loses user input)
        //  - briefly flips MFA enrollment query to stale `enrolled:false`,
        //    which used to cause the admin enroll dialog to remount and
        //    silently delete the just-verified factor on cleanup.
        //
        // TOKEN_REFRESHED: fires on tab visibility (Supabase auto-refresh).
        // MFA_CHALLENGE_VERIFIED: fires immediately after a successful MFA
        //   challenge; the session AAL upgrades to aal2 but the user is
        //   unchanged.
        if (event === 'TOKEN_REFRESHED' || event === 'MFA_CHALLENGE_VERIFIED') {
          return;
        }

        if (session?.user) {
          const userId = session.user.id;
          const isSignIn = event === 'SIGNED_IN';

          setSession(session);
          setUser(session?.user ?? null);
          latestUserId = userId;
          latestUserIdRef.current = userId;

          const provider = session.user.app_metadata?.provider as string | undefined;

          if (!initialLoadComplete.current) {
            // First load: show spinner, fetch data, then mark complete
            setIsLoading(true);
            setTimeout(() => {
              if (latestUserId === userId) {
                fetchUserData(userId, isSignIn, session.user.created_at, provider, session.user)
                  .then(async (success) => {
                    if (success) {
                      // Check MFA on every session restore (prevents bypass on refresh)
                      const { data: aal } =
                        await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
                      if (aal?.nextLevel === 'aal2' && aal?.currentLevel === 'aal1') {
                        setMfaRequired(true);
                      }
                      setIsLoading(false);
                    }
                    // On failure (auth rejected / sign-out), let SIGNED_OUT event handle isLoading
                  })
                  .finally(() => {
                    initialLoadComplete.current = true;
                  });
              }
            }, 0);
          } else {
            // Subsequent events (e.g. SIGNED_IN on tab switch / session recovery):
            // fetch data silently WITHOUT setting isLoading=true.
            // Guard against infinite retry loops — skip if already fetching or max retries hit.
            if (fetchInFlight || silentRetryCount >= MAX_SILENT_RETRIES) {
              return;
            }
            fetchInFlight = true;
            silentRetryCount++;
            setTimeout(() => {
              if (latestUserId === userId) {
                fetchUserData(userId, false, session.user.created_at, provider, session.user)
                  .then(async (success) => {
                    if (success) {
                      silentRetryCount = 0; // Reset on success
                      // Check MFA on fresh sign-in (not just initial load)
                      if (isSignIn) {
                        const { data: aal } =
                          await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
                        if (aal?.nextLevel === 'aal2' && aal?.currentLevel === 'aal1') {
                          setMfaRequired(true);
                        }
                      }
                    }
                  })
                  .finally(() => {
                    fetchInFlight = false;
                  });
              } else {
                fetchInFlight = false;
              }
            }, 0);
          }
        } else {
          // Sign out
          setSession(null);
          setUser(null);
          latestUserId = null;
          latestUserIdRef.current = null;
          setProfile(null);
          setRole(null);
          setMfaRequired(false);
          setIsLoading(false);
          initialLoadComplete.current = true;
        }
      }));
    });

    return () => {
      cancelled = true;
      subscription?.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string, captchaToken?: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
      options: { captchaToken },
    });
    if (!error) {
      // Check MFA immediately BEFORE returning (prevents dashboard navigation race)
      let needsMfa = false;
      try {
        const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (aal?.nextLevel === 'aal2' && aal?.currentLevel === 'aal1') {
          setMfaRequired(true);
          needsMfa = true;
        }
      } catch {
        // MFA check failed — continue without MFA
      }

      // Record login event only when login is fully complete (no pending MFA)
      if (!needsMfa) {
        try {
          supabase
            .rpc('record_login_event', {
              p_user_agent: navigator.userAgent,
            })
            .then(null, () => {});
        } catch {
          // Silently ignore
        }
      }
    }
    return { error: error as Error | null };
  };

  const signUp = async (email: string, password: string, captchaToken?: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/`,
        captchaToken,
      },
    });
    return { data, error: error as Error | null };
  };

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    reseteazaCeasulSesiunii();
    setUser(null);
    setSession(null);
    setProfile(null);
    setRole(null);
  }, []);

  /**
   * Sesiunea a dispărut pe altă ușă — cel mai adesea o delogare de pe
   * `primkron.ro`, care șterge cookie-ul împărțit.
   *
   * NU se cheamă `signOut()` aici: ăla ar încerca să anunțe serverul, folosind
   * un token care tocmai a dispărut. N-avem ce anunța — sesiunea e deja stinsă
   * peste tot. Rămâne doar să ne purtăm ca atare.
   *
   * `mfaRequired` se stinge şi el: altfel un om prins la jumătatea verificării
   * în doi paşi ar rămâne pe ecranul cu codul, fără sesiune sub el.
   *
   * Şi aici se lasă un bilet. Măsurat pe 7 aug 2026: fără el, omul era scos în
   * 8 secunde pe ecranul de login, fără o vorbă. Uneori ştie de ce (tocmai s-a
   * delogat pe site), dar dacă doar i-a expirat cookie-ul, din locul lui
   * aplicaţia s-a închis singură.
   */
  const laSesiuneDisparuta = useCallback(() => {
    scrieMotivulDelogarii('Te-am delogat: sesiunea s-a încheiat în altă filă sau pe primkron.ro.');
    setUser(null);
    setSession(null);
    setProfile(null);
    setRole(null);
    setMfaRequired(false);
  }, []);

  useSesiuneImpartita(!!session, laSesiuneDisparuta);

  /**
   * Sesiunea a stat prea mult — n-a mai atins-o nimeni de două săptămâni, sau a
   * trecut plafonul de 90 de zile.
   *
   * Aici se cheamă `signOut()` adevărat, cu `scope` implicit, ca tokenul să fie
   * anulat şi PE SERVER. Altfel ar rămâne valabil în cookie, iar delogarea ar fi
   * doar un ecran schimbat — exact felul de siguranţă care arată bine şi nu
   * apără nimic.
   */
  const laSesiuneExpirata = useCallback(
    (motiv: string) => {
      /* Motivul se SCRIE, nu se strigă. La pornirea aplicaţiei, componenta care
         afişează notificări încă nu ascultă, iar biblioteca nu reia mesajele
         pierdute — măsurat: zero noduri pe ecran, deşi mesajul fusese trimis.
         Ecranul de login îl citeşte când ajunge acolo. */
      scrieMotivulDelogarii(motiv);
      void signOut();
    },
    [signOut]
  );

  useExpirareSesiune(!!session, laSesiuneExpirata);

  const resendConfirmation = async (email: string) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
    });
    return { error: error as Error | null };
  };

  const refreshProfile = async () => {
    if (user?.id) {
      await fetchUserData(user.id, false);
    }
  };

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      session,
      profile,
      role,
      dealershipId: profile?.dealership_id ?? null,
      isLoading,
      isEmailConfirmed: user?.email_confirmed_at != null,
      mfaRequired,
      setMfaRequired,
      signIn,
      signUp,
      signOut,
      resendConfirmation,
      refreshProfile,
    }),
    [user, session, profile, role, isLoading, mfaRequired, signOut]
  );

  // Don't render children until context is ready
  if (isLoading) {
    return (
      <AuthContext.Provider value={value}>
        <div className="flex min-h-screen items-center justify-center bg-background">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      </AuthContext.Provider>
    );
  }

  return (
    <AuthContext.Provider value={value}>
      <DealershipRealtimeMount />
      {children}
    </AuthContext.Provider>
  );
};

// Mounts the Realtime subscriptions for the authenticated dealership.
// Lives as a child of AuthContext.Provider so `useAuth()` resolves; no
// JSX so it doesn't introduce layout overhead.
function DealershipRealtimeMount() {
  useDealershipRealtime();
  return null;
}
