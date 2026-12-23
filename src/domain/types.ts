// Tipos del dominio del panel de ventas. Sin dependencias de Astro, servidor ni BD.
export type Role = 'admin' | 'sales' | 'logistics';
export type PaymentMethod = 'yape' | 'plin' | 'rappi' | 'cash' | 'transfer';
export type PaymentStatus = 'pending' | 'paid';
export type DeliveryStatus = 'pending' | 'on_the_way' | 'delivered';
export type ProductKind = 'flavor' | 'custom_roll' | 'box';
export type OptionKind = 'filling' | 'cover' | 'topping';

export interface Actor {
  id: string;
  name: string;
  role: Role;
}

export interface PanelProduct {
  id: string;
  name: string;
  kind: ProductKind;
  price: number;
  boxSize: number | null;
  image: string | null;
  visible: boolean;
  sort: number;
}

export interface PanelOption {
  kind: OptionKind;
  id: string;
  name: string;
  price: number;
  visible: boolean;
  sort: number;
}

export interface PanelCatalog {
  products: PanelProduct[];
  options: PanelOption[];
  maxToppings: number;
}

export type LineInput =
  | { kind: 'flavor'; productId: string; qty: number; unitPrice?: number }
  | {
      kind: 'custom_roll';
      productId: string;
      qty: number;
      unitPrice?: number;
      fillingId: string;
      coverId: string;
      toppingIds: string[];
    }
  | {
      kind: 'box';
      productId: string;
      qty: number;
      unitPrice?: number;
      flavors: { productId: string; qty: number }[];
    };

export interface OrderState {
  payment: PaymentStatus;
  delivery: DeliveryStatus;
  deliveredAt: Date | null;
  voidedAt: Date | null;
  createdBy: string;
}

export type Action =
  | 'order.create'
  | 'order.view'
  | 'order.edit'
  | 'order.pay'
  | 'order.deliver'
  | 'order.revertDelivered'
  | 'order.void'
  | 'reports.view'
  | 'catalog.manage'
  | 'users.manage';
