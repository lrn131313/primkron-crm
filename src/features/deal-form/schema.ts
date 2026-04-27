import { z } from 'zod';

export const dealFormSchema = z
  .object({
    customer_id: z.string().min(1, 'Clientul este obligatoriu'),
    car_id: z.string().optional().nullable(),
    assigned_to: z.string().min(1, 'Agentul este obligatoriu'),
    stage: z.string().min(1, 'Etapa este obligatorie'),
    expected_price: z.coerce.number().min(0).optional().nullable(),
    probability_percentage: z.number().min(0).max(100).optional().nullable(),
    source: z.string().optional().nullable(),
    priority: z.string().optional().nullable(),
    follow_up_date: z.string().optional().nullable(),
    loss_reason: z.string().optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.stage === 'pierdut' && !data.loss_reason?.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['loss_reason'],
        message: 'Motivul pierderii este obligatoriu pentru lead-urile pierdute',
      });
    }
  });

export type DealFormValues = z.infer<typeof dealFormSchema>;

export const DEAL_FORM_TABS = ['general', 'comercial'] as const;
export type TabValue = (typeof DEAL_FORM_TABS)[number];

export const DEAL_FORM_STEPS: { value: TabValue; label: string }[] = [
  { value: 'general', label: 'Bază' },
  { value: 'comercial', label: 'Comercial' },
];
