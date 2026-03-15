import { Building2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/hooks/useAuth';
import { useActiveBranches, useDefaultBranch } from '@/hooks/useBranches';

const STORAGE_KEY = 'crm-selected-branch';
const ALL_BRANCHES_VALUE = '__all__';

/**
 * Hook: returns the currently selected branch ID (or null for "all").
 * Other components import this to filter data by branch.
 */
export function useCurrentBranch(): string | null {
  const [branchId, setBranchId] = useState<string | null>(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored && stored !== ALL_BRANCHES_VALUE ? stored : null;
  });

  // Listen for storage changes from BranchSelector
  useEffect(() => {
    const handler = () => {
      const stored = localStorage.getItem(STORAGE_KEY);
      setBranchId(stored && stored !== ALL_BRANCHES_VALUE ? stored : null);
    };
    window.addEventListener('branch-changed', handler);
    return () => window.removeEventListener('branch-changed', handler);
  }, []);

  return branchId;
}

export const BranchSelector = () => {
  const { role } = useAuth();
  const { data: branches, isLoading } = useActiveBranches();
  const { defaultBranchId } = useDefaultBranch();
  const isOwner = role === 'owner' || role === 'saas_admin';

  // Determine initial value
  const initialValue = useMemo(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) return stored;
    // Agents default to their assigned branch
    if (!isOwner && defaultBranchId) return defaultBranchId;
    // Owners default to all
    return ALL_BRANCHES_VALUE;
  }, [isOwner, defaultBranchId]);

  const [selected, setSelected] = useState(initialValue);

  // Sync to localStorage + dispatch event
  const handleChange = useCallback((value: string) => {
    setSelected(value);
    localStorage.setItem(STORAGE_KEY, value);
    window.dispatchEvent(new Event('branch-changed'));
  }, []);

  // Don't render if no branches exist
  if (!isLoading && (!branches || branches.length === 0)) {
    return null;
  }

  // For non-owner with a single assigned branch, show label only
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
