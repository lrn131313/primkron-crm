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
  test_drive_date: string | null;
  test_drive_route: string | null;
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
  { value: 'signed', label: 'Semnat', color: 'green' },
  { value: 'cancelled', label: 'Anulat', color: 'red' },
] as const;

export type ContractStatus = 'draft' | 'generated' | 'signed' | 'cancelled';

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
            postal_code, cnp_cui, cnp, cui, representative_cnp, representative_id_series, representative_id_number, id_series, id_number, reg_commerce, representative_name, representative_first_name, representative_last_name,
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
      if (profile?.dealership_id && user?.id) {
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: user.id,
          userName: profile.full_name || 'Utilizator',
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
        queryClient.invalidateQueries({ queryKey: ['car-activity-log', data.car_id] });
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
              snapshot_data: customerSnapshot as unknown as Record<string, unknown>,
            });
          }
        } catch (snapshotError) {
          console.error('Failed to create contract party snapshot:', snapshotError);
          // Non-blocking — don't prevent signing
        }
      }

      // When a SALES contract is signed, sync car + pipeline + customer
      // Only sales contracts (cvcs, cvc_cadru) should cascade — other document types
      // (oferta, test_drive, pvr, ditl_*, atestare, anexa_spec) should NOT mark the car as sold
      const SALES_CONTRACT_TYPES = ['cvcs', 'cvc_cadru'];
      const isSalesContract = SALES_CONTRACT_TYPES.includes(data.document_type);

      if (input.status === 'signed' && isSalesContract) {
        const rollbackSteps: (() => Promise<void>)[] = [];

        try {
          // Step 1: Mark car as sold
          if (data.car_id) {
            // Fetch current car status for potential rollback
            const { data: prevCar } = await supabase
              .from('cars')
              .select('status, sold_at, sold_to')
              .eq('id', data.car_id)
              .single();

            const { error: carError } = await supabase
              .from('cars')
              .update({
                status: 'sold',
                sold_at: new Date().toISOString(),
                sold_to: data.customer_id || null,
              })
              .eq('id', data.car_id);

            if (carError) {
              throw new Error(`Statusul mașinii nu a putut fi actualizat: ${carError.message}`);
            }

            // Register rollback for car status
            rollbackSteps.push(async () => {
              await supabase
                .from('cars')
                .update({
                  status: prevCar?.status ?? 'available',
                  sold_at: prevCar?.sold_at ?? null,
                  sold_to: prevCar?.sold_to ?? null,
                })
                .eq('id', data.car_id!);
            });
          }

          // Step 2: Sync pipeline deal → castigat (filter by car_id to target the specific deal)
          if (data.customer_id && data.dealership_id) {
            let pipelineQuery = supabase
              .from('sales_pipeline')
              .select('id, stage, closed_date, probability_percentage')
              .eq('customer_id', data.customer_id)
              .eq('dealership_id', data.dealership_id)
              .is('closed_date', null);

            // Filter by car_id to target the specific deal, not all deals for this customer
            if (data.car_id) {
              pipelineQuery = pipelineQuery.eq('car_id', data.car_id);
            }

            const { data: matchingDeals } = await pipelineQuery;

            if (matchingDeals && matchingDeals.length > 0) {
              const dealIds = matchingDeals.map((d) => d.id);
              const { error: pipelineError } = await supabase
                .from('sales_pipeline')
                .update({
                  stage: 'castigat',
                  probability_percentage: 100,
                  stage_changed_at: new Date().toISOString(),
                  closed_date: new Date().toISOString().split('T')[0],
                })
                .in('id', dealIds);

              if (pipelineError) {
                throw new Error(`Pipeline-ul nu a putut fi actualizat: ${pipelineError.message}`);
              }

              // Register rollback for pipeline deals
              rollbackSteps.push(async () => {
                for (const deal of matchingDeals) {
                  await supabase
                    .from('sales_pipeline')
                    .update({
                      stage: deal.stage,
                      closed_date: deal.closed_date,
                      probability_percentage: deal.probability_percentage,
                    })
                    .eq('id', deal.id);
                }
              });
            }

            // Step 3: Sync customer lead_status → client
            const { data: prevCustomer } = await supabase
              .from('customers')
              .select('lead_status')
              .eq('id', data.customer_id)
              .single();

            const { error: customerError } = await supabase
              .from('customers')
              .update({ lead_status: 'client' })
              .eq('id', data.customer_id);

            if (customerError) {
              throw new Error(
                `Statusul clientului nu a putut fi actualizat: ${customerError.message}`
              );
            }

            rollbackSteps.push(async () => {
              await supabase
                .from('customers')
                .update({ lead_status: prevCustomer?.lead_status ?? 'nou' })
                .eq('id', data.customer_id!);
            });
          }
        } catch (syncError) {
          // Rollback all previous successful steps in reverse order
          for (let i = rollbackSteps.length - 1; i >= 0; i--) {
            try {
              await rollbackSteps[i]();
            } catch (rollbackErr) {
              console.error('Rollback step failed:', rollbackErr);
            }
          }

          // Revert the contract status back to its original value
          await supabase
            .from('contracts')
            .update({
              status: prevContract?.status ?? 'generated',
              signed_date: prevContract?.signed_date ?? null,
            })
            .eq('id', id);

          throw new Error(
            syncError instanceof Error
              ? `Semnarea contractului a eșuat: ${syncError.message}`
              : 'Semnarea contractului a eșuat. Toate modificările au fost anulate.'
          );
        }
      }

      // Reverse cascade: when a signed sales contract is cancelled/reverted,
      // undo the car→sold, pipeline→won, customer→client changes
      const REVERSE_SALES_TYPES = ['cvcs', 'cvc_cadru'];
      const wasSignedSalesContract =
        prevContract?.status === 'signed' &&
        REVERSE_SALES_TYPES.includes(prevContract?.document_type);
      const isNoLongerSigned = input.status && input.status !== 'signed';

      if (wasSignedSalesContract && isNoLongerSigned) {
        try {
          // Step 1: Revert car status back to available
          if (prevContract.car_id) {
            await supabase
              .from('cars')
              .update({ status: 'available', sold_at: null, sold_to: null })
              .eq('id', prevContract.car_id);
          }

          // Step 2: Revert pipeline deal (reopen it)
          if (prevContract.customer_id && prevContract.dealership_id) {
            let pipelineQuery = supabase
              .from('sales_pipeline')
              .select('id')
              .eq('customer_id', prevContract.customer_id)
              .eq('dealership_id', prevContract.dealership_id)
              .eq('stage', 'castigat');

            if (prevContract.car_id) {
              pipelineQuery = pipelineQuery.eq('car_id', prevContract.car_id);
            }

            const { data: wonDeals } = await pipelineQuery;
            if (wonDeals && wonDeals.length > 0) {
              await supabase
                .from('sales_pipeline')
                .update({
                  stage: 'negociere',
                  probability_percentage: 50,
                  stage_changed_at: new Date().toISOString(),
                  closed_date: null,
                })
                .in(
                  'id',
                  wonDeals.map((d) => d.id)
                );
            }
          }

          // Step 3: Revert customer lead_status (only if they have no other signed sales contracts)
          if (prevContract.customer_id) {
            const { count } = await supabase
              .from('contracts')
              .select('id', { count: 'exact', head: true })
              .eq('customer_id', prevContract.customer_id)
              .eq('status', 'signed')
              .in('document_type', REVERSE_SALES_TYPES)
              .neq('id', id);

            if (!count || count === 0) {
              await supabase
                .from('customers')
                .update({ lead_status: 'activ' })
                .eq('id', prevContract.customer_id);
            }
          }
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
        toast.success(`Status actualizat: ${statusLabel}`);
      } else {
        toast.success('Document actualizat cu succes');
      }
      if (profile?.dealership_id && user?.id) {
        const statusLabel = variables.status ? getContractStatusInfo(variables.status).label : null;
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: user.id,
          userName: profile.full_name || 'Utilizator',
          actionType: isSigned ? 'contract_signed' : 'contract_updated',
          entityType: 'contracts',
          entityId: data.id,
          customerId: data.customer_id || undefined,
          carId: data.car_id || undefined,
          description: isSigned
            ? `Contract semnat: ${data.contract_number}`
            : statusLabel
              ? `Status schimbat → ${statusLabel}: ${data.contract_number}`
              : `Document actualizat: ${data.contract_number}`,
        });
      }
      queryClient.invalidateQueries({ queryKey: ['document-activity-log', data.id] });
      if (data.customer_id) {
        queryClient.invalidateQueries({ queryKey: ['customer-activity-log', data.customer_id] });
      }
      if (data.car_id) {
        queryClient.invalidateQueries({ queryKey: ['car-activity-log', data.car_id] });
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

      const { error } = await supabase.from('contracts').delete().eq('id', id);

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
      if (profile?.dealership_id && user?.id && result) {
        await logActivity({
          dealershipId: profile.dealership_id,
          userId: user.id,
          userName: profile.full_name || 'Utilizator',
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
        queryClient.invalidateQueries({ queryKey: ['car-activity-log', result.carId] });
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Eroare la ștergere');
    },
  });
};
