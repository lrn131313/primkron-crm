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

    // Simetric cu regula de mai sus: „Câștigat" înseamnă că s-a bătut palma pe
    // o sumă. Mutarea pe „Câștigat" naște singură o vânzare, iar prețul ei se
    // ia de aici — dacă rubrica e goală, baza scria tăcut zero, și în listă
    // apărea un rând de „0,00 €" care arăta ca orice altă vânzare.
    //
    // În etapele dinainte prețul poate lipsi pe bună dreptate: încă nu se știe.
    if (data.stage === 'castigat' && !(Number(data.expected_price) > 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expected_price'],
        message: 'Prețul este obligatoriu pentru un deal câștigat',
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
