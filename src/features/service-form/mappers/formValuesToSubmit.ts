import type { PendingPhoto } from '@/components/service/ServicePhotoUpload';
import type { ServiceItemType, ServiceOrderInsert } from '@/hooks/useServiceOrders';
import type { ServiceFormValues } from '../schema';

export interface ServiceFormSubmitData extends ServiceOrderInsert {
  pendingPhotos: PendingPhoto[];
}

export function formValuesToSubmit(
  data: ServiceFormValues,
  pendingPhotos: PendingPhoto[]
): ServiceFormSubmitData {
  return {
    car_id: data.car_id,
    mechanic_text: data.mechanic_text || null,
    status: data.status,
    priority: data.priority,
    reception_date: data.reception_date,
    estimated_completion: data.estimated_completion || null,
    km_at_reception: data.km_at_reception,
    internal_notes: data.internal_notes || null,
    currency: data.currency,
    exchange_rate: data.exchange_rate,
    items: data.items
      .filter((item) => item.description.trim())
      .map((item, i) => {
        const unitPrice = item.unit_price ?? 0;
        return {
          ...(item.id ? { id: item.id } : {}),
          description: item.description,
          item_type: item.item_type as ServiceItemType,
          quantity: item.quantity,
          unit_price: unitPrice,
          total_price: item.quantity * unitPrice,
          sort_order: i,
        };
      }),
    parts: data.parts
      .filter((part) => part.part_name.trim())
      .map((part, i) => {
        const unitPrice = part.unit_price ?? 0;
        return {
          ...(part.id ? { id: part.id } : {}),
          part_name: part.part_name,
          part_number: part.part_number,
          quantity: part.quantity,
          unit_price: unitPrice,
          total_price: part.quantity * unitPrice,
          supplier: part.supplier,
          sort_order: i,
        };
      }),
    pendingPhotos,
  };
}
