import { Building2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';
import { useActiveBranches, useDefaultBranch } from '@/hooks/useBranches';
import { PUNCTE_DE_LUCRU_ACTIVE } from '@/lib/features/launchScope';

const STORAGE_KEY = 'crm-selected-branch';
const ALL_BRANCHES_VALUE = '__all__';
const BRANCH_CHANGED_EVENT = 'branch-changed';

function readStoredBranch(): string | null {
  const stored = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
  return stored && stored !== ALL_BRANCHES_VALUE ? stored : null;
}

/**
 * Returns the currently selected branch ID (or null when "all").
 * Listens to:
 *   - the in-window `branch-changed` event (fires when this tab writes), and
 *   - the cross-tab `storage` event (fires when other tabs write).
 */
export function useCurrentBranch(): string | null {
  const [branchId, setBranchId] = useState<string | null>(() => readStoredBranch());

  useEffect(() => {
    const sync = () => setBranchId(readStoredBranch());
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) sync();
    };

    window.addEventListener(BRANCH_CHANGED_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(BRANCH_CHANGED_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  /* Cât timp punctele de lucru sunt stinse, nu filtrăm pe niciunul.
   *
   * Fără linia asta, cine avea un punct ales înainte de stingere ar rămâne cu
   * el ales pentru totdeauna: ar vedea o parte din maşini şi n-ar mai avea de
   * unde să-l schimbe, fiindcă selectorul nu mai e pe ecran. */
  if (!PUNCTE_DE_LUCRU_ACTIVE) return null;

  return branchId;
}

export const BranchSelector = () => {
  const { role } = useAuth();
  const { data: branches, isLoading } = useActiveBranches();
  const { defaultBranchId } = useDefaultBranch();
  const isOwner = role === 'owner' || role === 'saas_admin';

  // Initial value comes from localStorage if present; otherwise we wait for
  // defaultBranchId / role data and sync via the effect below.
  const [selected, setSelected] = useState<string>(() => {
    const stored = typeof window !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    return stored ?? ALL_BRANCHES_VALUE;
  });

  // Once `defaultBranchId` resolves, sync the selection — but only if the user
  // never explicitly chose a branch (no localStorage entry yet).
  useEffect(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return;
    if (!isOwner && defaultBranchId) {
      setSelected(defaultBranchId);
    }
  }, [isOwner, defaultBranchId]);

  // Cross-tab sync: pick up changes from other tabs writing localStorage.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY && e.key !== null) return;
      const next = localStorage.getItem(STORAGE_KEY);
      if (next) setSelected(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const handleChange = useCallback((value: string) => {
    setSelected(value);
    localStorage.setItem(STORAGE_KEY, value);
    window.dispatchEvent(new Event(BRANCH_CHANGED_EVENT));
  }, []);

  if (!isLoading && (!branches || branches.length === 0)) {
    return null;
  }

  if (!isOwner && defaultBranchId && branches?.length === 1) {
    const branch = branches[0];
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground border-l border-border pl-3">
        <Building2 className="h-4 w-4 shrink-0" />
        <span className="truncate max-w-[140px]">{branch.name}</span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Building2 className="h-4 w-4 text-muted-foreground shrink-0 hidden sm:block" />
      <Select value={selected} onValueChange={handleChange}>
        <SelectTrigger className="h-8 w-[160px] md:w-[200px] text-xs md:text-sm">
          <SelectValue placeholder="Punct de lucru" />
        </SelectTrigger>
        <SelectContent>
          {isOwner && <SelectItem value={ALL_BRANCHES_VALUE}>Toate punctele</SelectItem>}
          {branches?.map((branch) => (
            <SelectItem key={branch.id} value={branch.id}>
              {branch.name}
              {branch.city ? ` — ${branch.city}` : ''}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
};
