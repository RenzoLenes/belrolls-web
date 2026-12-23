import { createStore } from 'zustand/vanilla';
import { lineListUnitPrice, orderTotal } from '../../../domain/pricing';
import type { LineInput, PanelCatalog, PaymentMethod, PaymentStatus } from '../../../domain/types';
// Solo tipos: así nada del servidor entra al bundle del navegador.
import type { CreateOrderInput } from '../../../server/orders/service';

export type CartLine = LineInput & { key: string; listUnitPrice: number };

export interface CustomRollSpec {
  productId: string;
  fillingId: string;
  coverId: string;
  toppingIds: string[];
}

export interface PosCustomer {
  phone: string;
  name: string;
  // undefined = no tocado (el servidor conserva lo guardado); '' o null = borrar; valor = fijar.
  dni?: string | null;
  note?: string | null;
}

interface PosData {
  step: 1 | 2 | 3;
  lines: CartLine[];
  customer: PosCustomer;
  deliveryDate: string;
  deliveryAddress: string;
  saveAddress: boolean;
  comment: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  submitting: boolean;
  // null al crear; el id del pedido al editar (la pantalla llama a orders.edit en vez de create).
  orderId: string | null;
}

export interface PosState extends PosData {
  addFlavor: (productId: string) => void;
  addCustomRoll: (spec: CustomRollSpec) => void;
  addBox: (productId: string, flavors: { productId: string; qty: number }[]) => void;
  setQty: (key: string, qty: number) => void;
  setUnitPrice: (key: string, cents: number) => void;
  setStep: (n: 1 | 2 | 3) => void;
  setCustomer: (patch: Partial<PosCustomer>) => void;
  setDeliveryDate: (d: string) => void;
  setDeliveryAddress: (a: string) => void;
  setSaveAddress: (b: boolean) => void;
  setComment: (c: string) => void;
  setPaymentMethod: (m: PaymentMethod) => void;
  setPaymentStatus: (s: PaymentStatus) => void;
  setSubmitting: (b: boolean) => void;
  toInput: () => CreateOrderInput;
  reset: () => void;
  total: () => number;
  count: () => number;
}

export function createPosStore(catalog: PanelCatalog, initial?: { orderId: string; input: CreateOrderInput }) {
  let seq = 0;
  const nextKey = () => `l${++seq}`;
  // Líneas que llegaron de un pedido guardado con precio cobrado: se siguen mandando al editar.
  const storedPrice = new Set<string>();

  const withList = (line: LineInput): CartLine => ({
    ...line,
    key: nextKey(),
    listUnitPrice: lineListUnitPrice(line, catalog),
  });
  const chargedOf = (l: CartLine) => l.unitPrice ?? l.listUnitPrice;

  const startState = (): PosData => {
    storedPrice.clear();
    if (!initial) {
      return {
        step: 1,
        lines: [],
        customer: { phone: '', name: '' },
        deliveryDate: '',
        deliveryAddress: '',
        saveAddress: false,
        comment: '',
        paymentMethod: 'yape',
        paymentStatus: 'pending',
        submitting: false,
        orderId: null,
      };
    }
    const i = initial.input;
    const lines = i.lines.map((l) => {
      const cl = withList(l);
      if (l.unitPrice !== undefined) storedPrice.add(cl.key);
      return cl;
    });
    return {
      step: 1,
      lines,
      customer: { ...i.customer },
      deliveryDate: i.deliveryDate,
      deliveryAddress: i.deliveryAddress,
      saveAddress: i.saveAddress,
      comment: i.comment ?? '',
      paymentMethod: i.paymentMethod,
      paymentStatus: i.paymentStatus,
      submitting: false,
      orderId: initial.orderId,
    };
  };

  return createStore<PosState>((set, get) => ({
    ...startState(),

    addFlavor: (productId) =>
      set((s) => {
        const existing = s.lines.find((l) => l.kind === 'flavor' && l.productId === productId);
        if (existing) {
          return { lines: s.lines.map((l) => (l.key === existing.key ? { ...l, qty: l.qty + 1 } : l)) };
        }
        return { lines: [...s.lines, withList({ kind: 'flavor', productId, qty: 1 })] };
      }),

    addCustomRoll: (spec) =>
      set((s) => ({ lines: [...s.lines, withList({ kind: 'custom_roll', qty: 1, ...spec })] })),

    addBox: (productId, flavors) =>
      set((s) => ({ lines: [...s.lines, withList({ kind: 'box', productId, qty: 1, flavors })] })),

    setQty: (key, qty) =>
      set((s) => ({
        lines:
          qty <= 0
            ? s.lines.filter((l) => l.key !== key)
            : s.lines.map((l) => (l.key === key ? { ...l, qty } : l)),
      })),

    setUnitPrice: (key, cents) =>
      set((s) => ({ lines: s.lines.map((l) => (l.key === key ? { ...l, unitPrice: cents } : l)) })),

    setStep: (step) => set({ step }),
    setCustomer: (patch) => set((s) => ({ customer: { ...s.customer, ...patch } })),
    setDeliveryDate: (deliveryDate) => set({ deliveryDate }),
    setDeliveryAddress: (deliveryAddress) => set({ deliveryAddress }),
    setSaveAddress: (saveAddress) => set({ saveAddress }),
    setComment: (comment) => set({ comment }),
    setPaymentMethod: (paymentMethod) => set({ paymentMethod }),
    setPaymentStatus: (paymentStatus) => set({ paymentStatus }),
    setSubmitting: (submitting) => set({ submitting }),

    toInput: () => {
      const s = get();
      const lines = s.lines.map((cl) => {
        // Se quitan key y listUnitPrice: el servidor calcula el precio de lista.
        const { key, listUnitPrice, unitPrice, ...rest } = cl;
        const send = unitPrice !== undefined && (unitPrice !== listUnitPrice || storedPrice.has(key));
        return (send ? { ...rest, unitPrice } : rest) as LineInput;
      });
      const customer: CreateOrderInput['customer'] = { phone: s.customer.phone, name: s.customer.name };
      if (s.customer.dni !== undefined) customer.dni = s.customer.dni;
      if (s.customer.note !== undefined) customer.note = s.customer.note;
      return {
        customer,
        saveAddress: s.saveAddress,
        deliveryDate: s.deliveryDate,
        deliveryAddress: s.deliveryAddress,
        comment: s.comment,
        paymentMethod: s.paymentMethod,
        paymentStatus: s.paymentStatus,
        lines,
      };
    },

    reset: () => set(startState()),

    total: () => orderTotal(get().lines.map((l) => ({ qty: l.qty, unitPrice: chargedOf(l) }))),
    count: () => get().lines.reduce((n, l) => n + l.qty, 0),
  }));
}
