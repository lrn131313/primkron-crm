import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  Car,
  FileCheck,
  FileCheck2,
  FileQuestion,
  FileSpreadsheet,
  FileText,
  FileX,
  type LucideIcon,
  Tag,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { logActivity } from '@/lib/activityLogger';
import { queryKeys } from '@/lib/queryKeys';

// Types
export interface Contract {
  id: string;
  dealership_id: string;
  customer_id: string;
  car_id: string | null;
  contract_number: string;
  document_type: ContractType;
  document_number: string | null;
  sale_price: number;
  down_payment: number | null;
  payment_method: string | null;
  status: ContractStatus;
  signed_date: string | null;
  pdf_url: string | null;
  notes: string | null;
  cost_at_signing: number | null;
  list_price_at_signing: number | null;
  test_drive_date: string | null;
  test_drive_route: string | null;
  test_drive_duration: number | null;
  test_drive_km_start: number | null;
  test_drive_interested: boolean | null;
  assigned_agent_id: string | null;
  contract_data: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
  // Joined data
  customer?: {
    id: string;
    first_name: string | null;
    last_name: string | null;
    company_name: string | null;
    customer_type: string;
    email: string;
    phone: string;
  };
  car?: {
    id: string;
    make: string;
    model: string;
    year: number;
    vin: string;
    stock_number: string;
  };
  creator?: {
    full_name: string;
  };
}

export interface ContractTypeInfo {
  value: ContractType;
  label: string;
  description: string;
  icon: LucideIcon;
  requiresCar: boolean;
  requiresCustomer: boolean;
}

export const CONTRACT_TYPES: ContractTypeInfo[] = [
  {
    value: 'cvcs',
    label: 'Contract Vânzare-Cumpărare Standard',
    description: 'Contract standard pentru vânzare națională PF/PJ',
    icon: FileText,
    requiresCar: true,
    requiresCustomer: true,
  },
  {
    value: 'test_drive',
    label: 'Formular Test-Drive',
    description: 'Autorizare pentru test-drive',
    icon: Car,
    requiresCar: true,
    requiresCustomer: true,
  },
  {
    value: 'cvc_cadru',
    label: 'Contract Cadru (PJ)',
    description: 'Contract cadru PJ-PF sau PJ-PJ',
    icon: Building2,
    requiresCar: true,
    requiresCustomer: true,
  },
  {
    value: 'oferta',
    label: 'Ofertă Auto Rulat',
    description: 'Ofertă de preț pentru vehicul',
    icon: Tag,
    requiresCar: true,
    requiresCustomer: true,
  },
  {
    value: 'anexa_spec',
    label: 'ANEXA 1 - Specificație Tehnică',
    description: 'Specificații tehnice și dotări',
    icon: FileSpreadsheet,
    requiresCar: true,
    requiresCustomer: true,
  },
  {
    value: 'ditl_inreg',
    label: 'Luare în Evidență DITL',
    description: 'Formular înregistrare fiscală',
    icon: FileCheck,
    requiresCar: true,
    requiresCustomer: true,
  },
  {
    value: 'ditl_scot',
    label: 'Scoatere din Evidență Fiscală',
    description: 'Formular radiere fiscală',
    icon: FileX,
    requiresCar: true,
    requiresCustomer: true,
  },
  {
    value: 'atestare',
    label: 'Cerere Atestare Fiscală',
    description: 'Cerere certificat fiscal',
    icon: FileQuestion,
    requiresCar: false,
    requiresCustomer: true,
  },
  {
    value: 'pvr',
    label: 'Proces Verbal Predare-Primire',
    description: 'PVR predare-primire vehicul',
    icon: FileCheck2,
    requiresCar: true,
    requiresCustomer: true,
  },
] as const;

export type ContractType =
  | 'cvcs'
  | 'test_drive'
  | 'cvc_cadru'
  | 'oferta'
  | 'anexa_spec'
  | 'ditl_inreg'
  | 'ditl_scot'
  | 'atestare'
  | 'pvr';

export const CONTRACT_STATUSES = [
  { value: 'draft', label: 'Draft', color: 'gray' },
  { value: 'generated', label: 'Generat', color: 'blue' },
  { value: 'trimis', label: 'Trimis', color: 'cyan' },
  { value: 'signed', label: 'Semnat', color: 'green' },
  { value: 'cancelled', label: 'Anulat', color: 'red' },
  { value: 'reziliat', label: 'Reziliat', color: 'orange' },
] as const;

export type ContractStatus = 'draft' | 'generated' | 'trimis' | 'signed' | 'cancelled' | 'reziliat';

export interface ContractFilters {
  search?: string;
  documentTypes?: ContractType[];
  statuses?: ContractStatus[];
  agentIds?: string[];
  customerId?: string;
  carId?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateContractInput {
  document_type: ContractType;
  customer_id?: string;
  car_id?: string;
  signed_date?: string;
  sale_price?: number;
  down_payment?: number;
  payment_method?: string;
  notes?: string;
  customer_feedback?: string;
  test_drive_date?: string;
  test_drive_route?: string;
  test_drive_duration?: number;
  test_drive_km_start?: number;
  test_drive_km_end?: number;
  assigned_agent_id?: string;
  status?: ContractStatus;
  test_drive_interested?: boolean;
  contract_data?: Record<string, unknown>;
}

export interface UpdateContractInput extends Partial<CreateContractInput> {
  id: string;
  status?: ContractStatus;
}

// Helper functions
export const getContractTypeInfo = (type: ContractType): ContractTypeInfo => {
  return CONTRACT_TYPES.find((t) => t.value === type) || CONTRACT_TYPES[0];
};

export const getContractStatusInfo = (status: ContractStatus) => {
  return CONTRACT_STATUSES.find((s) => s.value === status) || CONTRACT_STATUSES[0];
};

const generateContractNumber = (type: ContractType): string => {
  const prefixes: Record<ContractType, string> = {
    cvcs: 'CVC',
    test_drive: 'TD',
    cvc_cadru: 'CC',
    oferta: 'OFR',
    anexa_spec: 'ANX',
    ditl_inreg: 'DIN',
    ditl_scot: 'DSC',
    atestare: 'ATF',
    pvr: 'PVR',
  };

  const year = new Date().getFullYear();
  const seq = Date.now().toString().slice(-6);
  return `${prefixes[type]}-${year}-${seq}`;
};

// Hooks
export const useContracts = (filters?: ContractFilters) => {
  const { profile } = useAuth();

  return useQuery({
    placeholderData: keepPreviousData,
    queryKey: ['contracts', profile?.dealership_id, filters],
    queryFn: async () => {
      if (!profile?.dealership_id) return [];

      let query = supabase
        .from('contracts')
        .select(`
          *,
          customer:customers!contracts_customer_id_fkey(
            id, first_name, last_name, company_name, customer_type, email, phone
          ),
          car:cars!contracts_car_id_fkey(
            id, make, model, year, vin, stock_number
          ),
          creator:profiles!contracts_created_by_fkey(full_name)
        `)
        .eq('dealership_id', profile.dealership_id)
        .is('deleted_at', null)
        .order('updated_at', { ascending: false, nullsFirst: false });

      if (filters?.documentTypes && filters.documentTypes.length > 0) {
        query = query.in('document_type', filters.documentTypes);
      }
      if (filters?.statuses && filters.statuses.length > 0) {
        query = query.in('status', filters.statuses);
      }
      if (filters?.agentIds && filters.agentIds.length > 0) {
        query = query.in('created_by', filters.agentIds);
      }
      if (filters?.customerId) {
        query = query.eq('customer_id', filters.customerId);
      }
      if (filters?.carId) {
        query = query.eq('car_id', filters.carId);
      }
      if (filters?.dateFrom) {
        query = query.gte('created_at', filters.dateFrom);
      }
      if (filters?.dateTo) {
        const endOfDay = filters.dateTo.includes('T')
          ? filters.dateTo
          : `${filters.dateTo}T23:59:59.999Z`;
        query = query.lte('created_at', endOfDay);
      }
      // Search filtering is done client-side to also match customer name and car

      const { data, error } = await query;
      if (error) throw error;
      return data as Contract[];
    },
    enabled: !!profile?.dealership_id,
  });
};

export const useContract = (id: string) => {
  const { profile } = useAuth();

  return useQuery({
    queryKey: ['contract', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contracts')
        .select(`
          *,
          customer:customers!contracts_customer_id_fkey(
            id, first_name, last_name, company_name, customer_type, email, phone,
            city, county, street, street_number, building, staircase, floor, apartment,
            postal_code, cnp, cui, representative_cnp, representative_id_series, representative_id_number, id_series, id_number, reg_commerce, representative_first_name, representative_last_name,
            iban, bank
          ),
          car:cars!contracts_car_id_fkey(
            id, make, model, year, vin, stock_number, color_exterior, color_type, engine,
            transmission, mileage, list_price, horsepower, drivetrain, fuel_type, body_type,
            engine_serial, engine_capacity_cc, emission_standard, co2_emissions,
            civ_series, features, num_keys, trim, doors, generation,
            fabrication_date, vat_deductible, registered_in_romania,
            certificat_autenticitate_seria, certificat_autenticitate_numar
          )
        `)
        .eq('id', id)
        .single();

      if (error) throw error;
      return data as Contract;
    },
    enabled: !!id && !!profile?.dealership_id,
  });
};

export const useCreateContract = () => {
  const queryClient = useQueryClient();
  const { profile, user } = useAuth();

  return useMutation({
    mutationFn: async (input: CreateContractInput) => {
      if (!profile?.dealership_id) throw new Error('Nu ești autentificat');

      const typeInfo = getContractTypeInfo(input.document_type);

      // Validate required fields based on document type
      if (typeInfo.requiresCustomer && !input.customer_id) {
        throw new Error('Clientul este obligatoriu pentru acest tip de document');
      }
      if (typeInfo.requiresCar && !input.car_id) {
        throw new Error('Mașina este obligatorie pentru acest tip de document');
      }

      // DB requires customer_id for all document types
      if (!input.customer_id) {
        throw new Error('Clientul este obligatoriu');
      }

      const contractNumber = generateContractNumber(input.document_type);

      const { data, error } = await supabase
        .from('contracts')
        .insert({
          dealership_id: profile.dealership_id,
          created_by: user?.id || null,
          contract_number: contractNumber,
          document_type: input.document_type,
          customer_id: input.customer_id,
          car_id: input.car_id || null,
          sale_price: input.sale_price || 0,
          down_payment: input.down_payment || null,
          payment_method: input.payment_method || null,
          signed_date: input.signed_date ? input.signed_date.split('T')[0] : null,
          notes: input.notes || null,
          customer_feedback: input.customer_feedback || null,
          test_drive_date: input.test_drive_date || null,
          test_drive_route: input.test_drive_route || null,
          test_drive_duration: input.test_drive_duration || null,
          test_drive_km_start: input.test_drive_km_start || null,
          test_drive_km_end: input.test_drive_km_end || null,
          test_drive_interested: input.test_drive_interested ?? null,
          assigned_agent_id: input.assigned_agent_id || null,
          contract_data: input.contract_data
            ? JSON.parse(JSON.stringify(input.contract_data))
            : null,
          status: input.status || 'draft',
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: async (data) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      const isTestDrive = data.document_type === 'test_drive';
      if (isTestDrive) {
        queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      }
      toast.success(isTestDrive ? 'Test drive programat cu succes' : 'Document creat cu succes');
      if (profile) {
        await logActivity({
          actionType: isTestDrive ? 'test_drive_created' : 'contract_created',
          entityType: isTestDrive ? 'test_drives' : 'contracts',
          entityId: data.id,
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
          description: isTestDrive
            ? `Test drive programat: ${data.contract_number}`
            : `Document creat: ${data.contract_number}`,
        });
      }
      queryClient.invalidateQueries({ queryKey: ['document-activity-log', data.id] });
      if (data.customer_id) {
        queryClient.invalidateQueries({ queryKey: ['customer-activity-log', data.customer_id] });
      }
      if (data.car_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(data.car_id) });
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la crearea documentului');
    },
  });
};

export const useUpdateContract = () => {
  const queryClient = useQueryClient();
  const { profile, user } = useAuth();

  return useMutation({
    mutationFn: async (input: UpdateContractInput) => {
      const { id, contract_data, signed_date, ...restData } = input;

      // Build update object with proper types
      const updatePayload: Record<string, unknown> = { ...restData };

      // signed_date is a DATE column — always normalize to YYYY-MM-DD
      if (signed_date !== undefined) {
        updatePayload.signed_date = signed_date ? signed_date.split('T')[0] : null;
      }
      if (contract_data !== undefined) {
        updatePayload.contract_data = contract_data
          ? JSON.parse(JSON.stringify(contract_data))
          : null;
      }

      // Capture original status for potential rollback and reverse cascade
      const { data: prevContract } = await supabase
        .from('contracts')
        .select('status, signed_date, document_type, car_id, customer_id, dealership_id')
        .eq('id', id)
        .single();

      const { data, error } = await supabase
        .from('contracts')
        .update(updatePayload)
        .eq('id', id)
        .select(
          '*, customer:customers!contracts_customer_id_fkey(first_name, last_name, company_name, customer_type)'
        )
        .single();

      if (error) throw error;

      // When contract is signed, create a snapshot of the customer data (non-blocking)
      if (input.status === 'signed' && data.customer_id && data.dealership_id) {
        try {
          const { data: customerSnapshot } = await supabase
            .from('customers')
            .select('*')
            .eq('id', data.customer_id)
            .single();

          if (customerSnapshot) {
            await supabase.from('contract_party_snapshots').insert({
              contract_id: data.id,
              customer_id: data.customer_id,
              dealership_id: data.dealership_id,
              snapshot_data: customerSnapshot as unknown as Json,
            });
          }
        } catch (snapshotError) {
          console.error('Failed to create contract party snapshot:', snapshotError);
          // Non-blocking — don't prevent signing
        }
      }

      // When a SALES contract is signed, cascade via RPC (atomic, server-side)
      const SALES_CONTRACT_TYPES = ['cvcs', 'cvc_cadru'];
      const isSalesContract = SALES_CONTRACT_TYPES.includes(data.document_type);

      if (input.status === 'signed' && isSalesContract && data.car_id && data.customer_id) {
        const { error: cascadeError } = await supabase.rpc('apply_sold_car_cascade', {
          p_car_id: data.car_id,
          p_customer_id: data.customer_id,
          p_dealership_id: data.dealership_id,
        });

        if (cascadeError) {
          // Revert contract status
          await supabase
            .from('contracts')
            .update({
              status: prevContract?.status ?? 'generated',
              signed_date: prevContract?.signed_date ?? null,
            })
            .eq('id', id);
          throw new Error(`Semnarea contractului a eșuat: ${cascadeError.message}`);
        }
      }

      // Reverse cascade: when a signed sales contract is reverted, undo via RPC
      const REVERSE_SALES_TYPES = ['cvcs', 'cvc_cadru'];
      const wasSignedSalesContract =
        prevContract?.status === 'signed' &&
        REVERSE_SALES_TYPES.includes(prevContract?.document_type);
      const isNoLongerSigned = input.status && input.status !== 'signed';

      if (wasSignedSalesContract && isNoLongerSigned && prevContract.car_id) {
        try {
          // RPC clears sold_at/sold_to, revokes contracts, reverts deals+customer
          await supabase.rpc('revert_sold_car_cascade', {
            p_car_id: prevContract.car_id,
            p_dealership_id: prevContract.dealership_id,
          });
          // Also revert car status to available
          await supabase.from('cars').update({ status: 'available' }).eq('id', prevContract.car_id);
        } catch (reverseError) {
          console.error('Reverse cascade failed:', reverseError);
          // Non-blocking — contract status change already succeeded
        }
      }

      return data;
    },
    onSuccess: async (data, variables) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: ['contract', data.id] });
      queryClient.invalidateQueries({ queryKey: ['contract-snapshot', data.id] });
      queryClient.invalidateQueries({ queryKey: queryKeys.cars });
      queryClient.invalidateQueries({ queryKey: queryKeys.reportContracts() });
      queryClient.invalidateQueries({ queryKey: queryKeys.reportCars() });
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline });
      queryClient.invalidateQueries({ queryKey: queryKeys.customers });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      queryClient.invalidateQueries({ queryKey: queryKeys.carReservations });
      if (data.document_type === 'test_drive') {
        queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      }
      const isSigned = variables.status === 'signed';
      if (variables.status) {
        const statusLabel = getContractStatusInfo(variables.status).label;
        toast.success('Status actualizat', { description: statusLabel });
      } else {
        toast.success('Document actualizat cu succes');
      }
      if (profile) {
        const statusLabel = variables.status ? getContractStatusInfo(variables.status).label : null;
        await logActivity({
          actionType: isSigned ? 'contract_signed' : 'contract_updated',
          entityType: 'contracts',
          entityId: data.id,
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
          description: isSigned
            ? `Contract semnat: ${data.contract_number}`
            : statusLabel
              ? `Contract status: ${statusLabel}`
              : `Document actualizat: ${data.contract_number}`,
        });
      }
      queryClient.invalidateQueries({ queryKey: ['document-activity-log', data.id] });
      if (data.customer_id) {
        queryClient.invalidateQueries({ queryKey: ['customer-activity-log', data.customer_id] });
      }
      if (data.car_id) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(data.car_id) });
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la actualizare');
    },
  });
};

export const useContractSnapshot = (contractId: string) => {
  return useQuery({
    queryKey: ['contract-snapshot', contractId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contract_party_snapshots')
        .select('*')
        .eq('contract_id', contractId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
    enabled: !!contractId,
  });
};

export const useDeleteContract = () => {
  const queryClient = useQueryClient();
  const { profile, user } = useAuth();

  return useMutation({
    mutationFn: async (id: string) => {
      // Fetch contract info before deletion for activity log
      const { data: contractData } = await supabase
        .from('contracts')
        .select('contract_number, customer_id, car_id, document_type')
        .eq('id', id)
        .single();

      const { error } = await supabase
        .from('contracts')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', id);

      if (error) throw error;
      return {
        id,
        contractNumber: contractData?.contract_number,
        customerId: contractData?.customer_id,
        carId: contractData?.car_id,
        documentType: contractData?.document_type,
      };
    },
    onSuccess: async (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts });
      queryClient.invalidateQueries({ queryKey: queryKeys.calendarEvents });
      queryClient.invalidateQueries({ queryKey: queryKeys.allTestDrives });
      queryClient.invalidateQueries({ queryKey: queryKeys.upcomingTestDrives() });
      const isTestDrive = result?.documentType === 'test_drive';
      toast.success(isTestDrive ? 'Test drive șters' : 'Document șters');
      if (profile && result) {
        await logActivity({
          actionType: isTestDrive ? 'test_drive_deleted' : 'contract_deleted',
          entityType: isTestDrive ? 'test_drives' : 'contracts',
          entityId: result.id,
          customerId: result.customerId || undefined,
          carId: result.carId || undefined,
          description: isTestDrive
            ? `Test drive șters: ${result.contractNumber || ''}`
            : `Document șters: ${result.contractNumber || ''}`,
        });
      }
      if (result?.customerId) {
        queryClient.invalidateQueries({ queryKey: ['customer-activity-log', result.customerId] });
      }
      if (result?.carId) {
        queryClient.invalidateQueries({ queryKey: queryKeys.carActivityLog(result.carId) });
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la ștergere');
    },
  });
};
