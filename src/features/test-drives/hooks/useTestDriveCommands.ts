// State-machine commands for test-drive — each maps to a server-validated RPC.
// Use these instead of `update.mutate({ status: 'cancelled' })` so server-side
// audit trail + transition validation always run (INV-55).

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  applyOptimisticTestDriveUpdate,
  invalidateTestDriveCaches,
  type MutationContext,
  rollbackOptimisticTestDriveUpdate,
} from '@/features/test-drives/lib/testDriveMutationHelpers';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { aratEroarea } from '@/lib/aratEroarea';

export interface CancelInput {
  id: string;
  reason?: string | null;
}

export interface NoShowInput {
  id: string;
}

export interface RescheduleInput {
  id: string;
  date: string; // ISO timestamp
  route?: string | null;
  duration?: number | null;
}

export interface CompleteInput {
  id: string;
  km_end: number | null;
  feedback?: string | null;
  interested?: boolean | null;
}

export function useTestDriveCommands() {
  const queryClient = useQueryClient();
  const { profile } = useAuth();
  const dealershipId = profile?.dealership_id;

  const cancel = useMutation({
    mutationFn: async ({ id, reason = null }: CancelInput) => {
      const { error } = await supabase.rpc('cancel_test_drive', {
        p_test_drive_id: id,
        p_reason: reason,
      });
      if (error) throw error;
      return { id };
    },
    onMutate: async ({ id }) => {
      if (!dealershipId) return undefined;
      return applyOptimisticTestDriveUpdate(queryClient, id, dealershipId, {
        status: 'cancelled',
      });
    },
    onError: (error: Error, { id }, context) => {
      rollbackOptimisticTestDriveUpdate(
        queryClient,
        context as MutationContext | undefined,
        id,
        dealershipId
      );
      aratEroarea(error, 'Nu s-a putut salva test drive-ul.');
    },
    onSettled: (_data, _error, { id }, context) => {
      // TD-U6: derive customer_id/car_id from optimistic context so cross-
      // module activity-log caches (Customer detail, Car detail) refresh too.
      const ctx = context as MutationContext | undefined;
      const snap = ctx?.prevRows?.[0]?.[1] ?? ctx?.prevPages?.[0]?.[1];
      invalidateTestDriveCaches(queryClient, {
        id,
        customerId: snap?.customer_id ?? null,
        carId: snap?.car_id ?? null,
        dealershipId,
      });
    },
  });

  const noShow = useMutation({
    mutationFn: async ({ id }: NoShowInput) => {
      const { error } = await supabase.rpc('no_show_test_drive', { p_test_drive_id: id });
      if (error) throw error;
      return { id };
    },
    onMutate: async ({ id }) => {
      if (!dealershipId) return undefined;
      return applyOptimisticTestDriveUpdate(queryClient, id, dealershipId, {
        status: 'no_show',
      });
    },
    onError: (error: Error, { id }, context) => {
      rollbackOptimisticTestDriveUpdate(
        queryClient,
        context as MutationContext | undefined,
        id,
        dealershipId
      );
      aratEroarea(error, 'Nu s-a putut salva test drive-ul.');
    },
    onSettled: (_data, _error, { id }, context) => {
      // TD-U6: derive customer_id/car_id from optimistic context so cross-
      // module activity-log caches (Customer detail, Car detail) refresh too.
      const ctx = context as MutationContext | undefined;
      const snap = ctx?.prevRows?.[0]?.[1] ?? ctx?.prevPages?.[0]?.[1];
      invalidateTestDriveCaches(queryClient, {
        id,
        customerId: snap?.customer_id ?? null,
        carId: snap?.car_id ?? null,
        dealershipId,
      });
    },
  });

  const reschedule = useMutation({
    mutationFn: async ({ id, date, route = null, duration = null }: RescheduleInput) => {
      const { error } = await supabase.rpc('reschedule_test_drive', {
        p_test_drive_id: id,
        p_test_drive_date: date,
        p_test_drive_route: route,
        p_test_drive_duration: duration,
      });
      if (error) throw error;
      return { id, date };
    },
    onMutate: async ({ id, date, route, duration }) => {
      if (!dealershipId) return undefined;
      const patch: Record<string, unknown> = {
        test_drive_date: date,
        status: 'scheduled',
      };
      if (route != null && route !== '') patch.test_drive_route = route;
      if (duration != null) patch.test_drive_duration = duration;
      return applyOptimisticTestDriveUpdate(queryClient, id, dealershipId, patch);
    },
    onError: (error: Error, { id }, context) => {
      rollbackOptimisticTestDriveUpdate(
        queryClient,
        context as MutationContext | undefined,
        id,
        dealershipId
      );
      aratEroarea(error, 'Nu s-a putut salva test drive-ul.');
    },
    onSettled: (_data, _error, { id }, context) => {
      // TD-U6: derive customer_id/car_id from optimistic context so cross-
      // module activity-log caches (Customer detail, Car detail) refresh too.
      const ctx = context as MutationContext | undefined;
      const snap = ctx?.prevRows?.[0]?.[1] ?? ctx?.prevPages?.[0]?.[1];
      invalidateTestDriveCaches(queryClient, {
        id,
        customerId: snap?.customer_id ?? null,
        carId: snap?.car_id ?? null,
        dealershipId,
      });
    },
  });

  const complete = useMutation({
    mutationFn: async ({ id, km_end, feedback = null, interested = null }: CompleteInput) => {
      const { error } = await supabase.rpc('complete_test_drive', {
        p_test_drive_id: id,
        p_test_drive_km_end: km_end,
        p_customer_feedback: feedback,
        p_test_drive_interested: interested,
      });
      if (error) throw error;
      return { id };
    },
    onMutate: async ({ id, km_end, feedback, interested }) => {
      if (!dealershipId) return undefined;
      const patch: Record<string, unknown> = {
        status: 'completed',
        test_drive_km_end: km_end,
      };
      if (feedback != null) patch.customer_feedback = feedback;
      if (interested != null) patch.test_drive_interested = interested;
      return applyOptimisticTestDriveUpdate(queryClient, id, dealershipId, patch);
    },
    onError: (error: Error, { id }, context) => {
      rollbackOptimisticTestDriveUpdate(
        queryClient,
        context as MutationContext | undefined,
        id,
        dealershipId
      );
      aratEroarea(error, 'Nu s-a putut salva test drive-ul.');
    },
    onSettled: (_data, _error, { id }, context) => {
      // TD-U6: derive customer_id/car_id from optimistic context so cross-
      // module activity-log caches (Customer detail, Car detail) refresh too.
      const ctx = context as MutationContext | undefined;
      const snap = ctx?.prevRows?.[0]?.[1] ?? ctx?.prevPages?.[0]?.[1];
      invalidateTestDriveCaches(queryClient, {
        id,
        customerId: snap?.customer_id ?? null,
        carId: snap?.car_id ?? null,
        dealershipId,
      });
    },
  });

  return { cancel, noShow, reschedule, complete };
}
