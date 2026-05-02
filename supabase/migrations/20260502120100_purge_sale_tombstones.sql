-- Purge any sales rows that were soft-deleted under the old flow.
-- Now that the UI hard-deletes via `delete_sale_cascade`, those tombstones
-- can't be reached and waste space. CASCADE wipes their child rows
-- (payments/notes/documents), so this is the same shape as the new RPC
-- minus the storage-object cleanup (those rows had no associated docs in
-- this DB; verified before migration).

DELETE FROM public.sales WHERE deleted_at IS NOT NULL;

-- Column intentionally NOT dropped — many client queries still apply
-- `.is('deleted_at', null)` defensively. They become no-ops; removing them
-- can be done in a future cleanup pass.
