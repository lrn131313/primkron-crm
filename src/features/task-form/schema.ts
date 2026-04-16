import { z } from 'zod';

export const taskFormSchema = z.object({
  title: z.string().min(1, 'Titlul este obligatoriu'),
  description: z.string().optional(),
  status: z.string().default('pending'),
  priority: z.string().default('medium'),
  task_type: z.string().default('other'),
  due_date: z.date().optional().nullable(),
  assigned_to: z.array(z.string()).min(1, 'Selectează cel puțin un agent'),
  related_customer_id: z.string().optional().nullable(),
  related_car_id: z.string().optional().nullable(),
  recurrence_type: z.string().default('none'),
  recurrence_interval: z.number().min(1).default(1),
  recurrence_end_date: z.date().optional().nullable(),
});

export type TaskFormValues = z.infer<typeof taskFormSchema>;
