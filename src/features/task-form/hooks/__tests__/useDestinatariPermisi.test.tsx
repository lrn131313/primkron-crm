import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDestinatariPermisi } from '@/features/task-form/hooks/useDestinatariPermisi';
import type { TeamMember } from '@/hooks/useTeamMembers';

// =============================================================================
// Cine poate primi un task (2026-08-07).
//
// Ce apără testele astea: agentul își dă de lucru DOAR sieși. Regula stă în
// bază — `_task_assignees_agentul_nu_da_de_lucru_altora`, care REFUZĂ cu
// `42501` — dar refuzul venea abia la salvare. Aici e lista pe care o vede
// omul, și trebuie să spună același lucru ca baza.
//
// Trei uși duc la aceeași regulă: dialogul de task, formularul de pagină și
// reasignarea în masă. De-aia întrebarea se pune într-un singur loc.
// =============================================================================

const mockUseAuth = vi.fn();
const mockUseTeamMembers = vi.fn();

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => mockUseAuth(),
}));
vi.mock('@/hooks/useTeamMembers', () => ({
  useTeamMembers: () => mockUseTeamMembers(),
}));

function membru(id: string, nume: string): TeamMember {
  return {
    id,
    first_name: nume,
    last_name: null,
    full_name: nume,
    email: `${id}@exemplu.ro`,
    avatar_url: null,
    phone: null,
    position: null,
    is_active: true,
    role: null,
    created_at: null,
    last_login: null,
  };
}

const ECHIPA = [membru('eu', 'Ana Agent'), membru('patron', 'Bogdan Patron')];

beforeEach(() => {
  mockUseTeamMembers.mockReturnValue({ members: ECHIPA });
});

describe('useDestinatariPermisi', () => {
  it('agentul se vede doar pe el în lista de bifat', () => {
    mockUseAuth.mockReturnValue({ role: 'agent', profile: { id: 'eu' } });

    const { result } = renderHook(() => useDestinatariPermisi());

    expect(result.current.membri.map((m) => m.id)).toEqual(['eu']);
    expect(result.current.esteAgent).toBe(true);
  });

  it('patronul îi vede pe toți', () => {
    mockUseAuth.mockReturnValue({ role: 'owner', profile: { id: 'patron' } });

    const { result } = renderHook(() => useDestinatariPermisi());

    expect(result.current.membri.map((m) => m.id)).toEqual(['eu', 'patron']);
    expect(result.current.esteAgent).toBe(false);
    expect(result.current.indiciu).toBeUndefined();
  });

  it('administratorul platformei îi vede pe toți', () => {
    mockUseAuth.mockReturnValue({ role: 'saas_admin', profile: { id: 'admin' } });

    const { result } = renderHook(() => useDestinatariPermisi());

    expect(result.current.membri).toHaveLength(2);
    expect(result.current.esteAgent).toBe(false);
  });

  it('agentul vede TOȚI colegii în `totiMembrii`, ca să citească numele puse de patron', () => {
    // Patronul se poate adăuga pe un task al agentului. Fără lista întreagă,
    // butonul ar scrie „1 agent" în loc de numele omului.
    mockUseAuth.mockReturnValue({ role: 'agent', profile: { id: 'eu' } });

    const { result } = renderHook(() => useDestinatariPermisi());

    expect(result.current.totiMembrii.map((m) => m.id)).toEqual(['eu', 'patron']);
  });

  it('agentul primește un indiciu scris, nu o listă goală fără explicație', () => {
    mockUseAuth.mockReturnValue({ role: 'agent', profile: { id: 'eu' } });

    const { result } = renderHook(() => useDestinatariPermisi());

    expect(result.current.indiciu).toBe('Îți poți da de lucru doar ție. Patronul repartizează.');
  });

  it('agent fără profil încărcat: lista rămâne goală, nu plină cu toți colegii', () => {
    // Momentul dintre „știu că e agent" și „știu cine e". Dacă am cădea pe
    // lista întreagă, omul ar bifa un coleg și ar lua `42501` la salvare.
    mockUseAuth.mockReturnValue({ role: 'agent', profile: null });

    const { result } = renderHook(() => useDestinatariPermisi());

    expect(result.current.membri).toEqual([]);
  });

  it('rolul încă neștiut nu strânge lista — nu ascundem colegii patronului din greșeală', () => {
    mockUseAuth.mockReturnValue({ role: null, profile: { id: 'patron' } });

    const { result } = renderHook(() => useDestinatariPermisi());

    expect(result.current.membri).toHaveLength(2);
    expect(result.current.esteAgent).toBe(false);
  });
});
