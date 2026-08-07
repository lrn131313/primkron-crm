import { useMemo } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { type TeamMember, useTeamMembers } from '@/hooks/useTeamMembers';

/**
 * Cine poate primi un task de la omul care completează formularul.
 *
 * Agentul își dă de lucru doar SIEȘI. Patronul (`owner`) și administratorul
 * platformei repartizează pe oricine din dealership.
 *
 * Regula stă în bază — `_task_assignees_agentul_nu_da_de_lucru_altora` — și
 * REFUZĂ, nu forțează: un task are mai mulți destinatari, iar rescrierea
 * tăcută a destinatarului ar transforma „dă-i lui Ion" în „ține-l tu".
 * De-aia lista de aici trebuie să spună de la început ce se poate, altfel
 * omul află abia la salvare, cu o eroare seacă.
 *
 * Există trei uși spre aceeași regulă — dialogul de task, formularul de
 * pagină și reasignarea în masă din listă. Ca să nu ajungă să spună lucruri
 * diferite, întrebarea se pune într-un singur loc: aici.
 */
export interface DestinatariPermisi {
  /** Membrii pe care omul îi poate bifa. Pentru agent: doar el. */
  membri: TeamMember[];
  /** Toți colegii, pentru afișarea numelor deja bifate de patron. */
  totiMembrii: TeamMember[];
  esteAgent: boolean;
  /** Textul de sub câmp. `undefined` când nu e nimic de explicat. */
  indiciu: string | undefined;
}

export function useDestinatariPermisi(): DestinatariPermisi {
  const { members } = useTeamMembers();
  const { role, profile } = useAuth();

  const esteAgent = role === 'agent';

  const membri = useMemo(
    () => (esteAgent ? members.filter((m) => m.id === profile?.id) : members),
    [esteAgent, members, profile?.id]
  );

  return {
    membri,
    totiMembrii: members,
    esteAgent,
    indiciu: esteAgent ? 'Îți poți da de lucru doar ție. Patronul repartizează.' : undefined,
  };
}
