import { useAuth } from '@/hooks/useAuth';
import { useOnboarding } from '@/hooks/useOnboarding';

/**
 * Datele MELE din configurare sunt încuiate?
 *
 * Fișa proprietarului (nume, prenume, telefon, funcție) e înghețată de
 * declanșatorul `profiles_datele_din_configurare_se_incuie` din bază, odată ce
 * configurarea contului s-a terminat. Numele lui se tipărește pe contracte și
 * procese-verbale deja semnate — „întocmit de".
 *
 * 🟥 Lacătul NU prinde agenții invitați: un agent nu trece prin configurare,
 * deci dacă l-am încuia n-ar putea nici măcar să-și scrie numele o dată. Iar
 * numele lui ajunge pe hârtia clientului la fel de sigur.
 *
 * Regula trăia scrisă de mână în două locuri (dialogul de editare și fișa de
 * profil). Două copii ale aceleiași condiții se despart în tăcere — de-aia stă
 * aici, într-un singur loc, iar ecranele o întreabă.
 *
 * Ecranul doar OGLINDEȘTE regula. Lacătul adevărat e în bază.
 */
export function useDateleMeleSuntIncuiate(): boolean {
  const { role } = useAuth();
  const { onboardingStatus } = useOnboarding();
  return role === 'owner' && onboardingStatus?.isComplete === true;
}
