-- Drop the clone_contract_to_draft RPC (DOC Slice 6, 20260509130000; re-created
-- with a plan-gating guard in 20260520130000). Contract duplication was removed
-- from the product on 2026-07-02 (documents batch, merge 09de9bdb) — the UI hook
-- useCloneContractToDraft was deleted, leaving this SECURITY DEFINER function
-- with zero callers. Dropping it closes the unused privileged surface.
DROP FUNCTION public.clone_contract_to_draft(uuid);
