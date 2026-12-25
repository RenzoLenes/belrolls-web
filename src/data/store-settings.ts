export interface Season {
  ordersFrom: string; // AAAA-MM-DD
  deliverFrom: string;
  deliverTo: string;
}

export interface StoreSettings {
  isSample: boolean;
  whatsapp: string;
  deliveryWeekdays: number[]; // 0 = domingo … 6 = sábado
  freeShippingMin: number; // monto del pedido en céntimos desde el que el envío es gratis
  leadHours: number;
  seasons: Season[];
  closedDates: string[]; // AAAA-MM-DD
}

// Ajustes reales de la tienda, confirmados por la dueña el 2026-12-24.
export const storeSettings: StoreSettings = {
  isSample: false,
  whatsapp: '51933632662',
  deliveryWeekdays: [1, 3, 5],
  freeShippingMin: 3500,
  leadHours: 24,
  seasons: [{ ordersFrom: '2026-12-18', deliverFrom: '2026-12-28', deliverTo: '2027-12-31' }],
  closedDates: [],
};
