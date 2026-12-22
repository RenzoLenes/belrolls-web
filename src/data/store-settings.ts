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

// Ajustes de muestra: reemplazar por los reales antes de publicar.
export const storeSettings: StoreSettings = {
  isSample: true,
  whatsapp: '51914907495',
  deliveryWeekdays: [1, 3, 5],
  freeShippingMin: 3500,
  leadHours: 24,
  seasons: [{ ordersFrom: '2026-12-18', deliverFrom: '2026-12-21', deliverTo: '2026-12-31' }],
  closedDates: [],
};
