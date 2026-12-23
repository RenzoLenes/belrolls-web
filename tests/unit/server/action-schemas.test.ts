import { describe, expect, it } from 'vitest';
import {
  createOrderSchema,
  deliverySchema,
  editOrderSchema,
  optionSchema,
  orderFiltersSchema,
  paymentSchema,
  productSchema,
  reportRangeSchema,
  userCreateSchema,
  voidSchema,
} from '../../../src/actions/schemas';

const uuid = '3f2b8c1e-5d4a-4b7e-9c1a-0d2e6f8a1b3c';
const valid = {
  customer: { phone: '933632662', name: 'Ana' },
  saveAddress: true,
  deliveryDate: '2026-12-24',
  deliveryAddress: 'Av. Lima 123',
  paymentMethod: 'yape',
  paymentStatus: 'pending',
  lines: [{ kind: 'flavor', productId: 'clasico', qty: 1 }],
};

describe('createOrderSchema', () => {
  it('normaliza el teléfono', () => {
    const r = createOrderSchema.safeParse({ ...valid, customer: { ...valid.customer, phone: '933 632 662' } });
    expect(r.data!.customer.phone).toBe('+51933632662');
  });

  it('rechaza un teléfono inválido con el mensaje en español', () => {
    const r = createOrderSchema.safeParse({ ...valid, customer: { ...valid.customer, phone: '12345678' } });
    expect(r.success).toBe(false);
    expect(r.error!.issues.map((i) => i.message)).toContain('El teléfono debe tener 9 dígitos');
  });

  it('rechaza fecha mal escrita, líneas vacías y cantidades no enteras', () => {
    expect(createOrderSchema.safeParse({ ...valid, deliveryDate: '24/12/2026' }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...valid, lines: [] }).success).toBe(false);
    expect(
      createOrderSchema.safeParse({ ...valid, lines: [{ kind: 'flavor', productId: 'clasico', qty: 1.5 }] }).success,
    ).toBe(false);
  });

  it('unitPrice es opcional y debe ser entero >= 0', () => {
    const line = { kind: 'flavor', productId: 'clasico', qty: 1 };
    const ok = createOrderSchema.safeParse({ ...valid, lines: [line] });
    expect('unitPrice' in ok.data!.lines[0]).toBe(false);
    expect(createOrderSchema.safeParse({ ...valid, lines: [{ ...line, unitPrice: 500 }] }).success).toBe(true);
    expect(createOrderSchema.safeParse({ ...valid, lines: [{ ...line, unitPrice: -1 }] }).success).toBe(false);
    expect(createOrderSchema.safeParse({ ...valid, lines: [{ ...line, unitPrice: 1.5 }] }).success).toBe(false);
  });

  it('acepta rol armado y caja', () => {
    const lines = [
      { kind: 'custom_roll', productId: 'rol', qty: 1, fillingId: 'f', coverId: 'c', toppingIds: ['t'] },
      { kind: 'box', productId: 'caja', qty: 1, flavors: [{ productId: 'clasico', qty: 4 }] },
    ];
    expect(createOrderSchema.safeParse({ ...valid, lines }).success).toBe(true);
  });

  describe('estados de dni y note (R8)', () => {
    const parse = (customer: object) => createOrderSchema.safeParse({ ...valid, customer: { ...valid.customer, ...customer } });

    it('omitido se queda omitido (no se vuelve null ni cadena vacía)', () => {
      const c = parse({}).data!.customer;
      expect('dni' in c).toBe(false);
      expect('note' in c).toBe(false);
    });

    it("'' y null se conservan para borrar", () => {
      const c = parse({ dni: '', note: null }).data!.customer;
      expect(c.dni).toBe('');
      expect(c.note).toBeNull();
      expect(parse({ dni: null, note: '' }).data!.customer.dni).toBeNull();
    });

    it('un valor se pasa; el DNI debe tener 8 dígitos', () => {
      const c = parse({ dni: '12345678', note: 'Timbre malo' }).data!.customer;
      expect(c.dni).toBe('12345678');
      expect(c.note).toBe('Timbre malo');
      expect(parse({ dni: '1234' }).success).toBe(false);
    });
  });
});

describe('editOrderSchema', () => {
  it('pide orderId uuid y el mismo input que crear', () => {
    expect(editOrderSchema.safeParse({ orderId: uuid, input: valid }).success).toBe(true);
    expect(editOrderSchema.safeParse({ orderId: 'x', input: valid }).success).toBe(false);
  });

  it('el input de editar no lleva paymentStatus propio al servicio', () => {
    const r = editOrderSchema.safeParse({ orderId: uuid, input: valid });
    expect('paymentStatus' in r.data!.input).toBe(false);
  });
});

describe('otros esquemas', () => {
  it('reportRangeSchema exige fechas reales y desde <= hasta', () => {
    expect(reportRangeSchema.safeParse({ from: '2026-12-31', to: '2026-12-01' }).success).toBe(false);
    expect(reportRangeSchema.safeParse({ from: '2026-12-01', to: '2026-12-31' }).success).toBe(true);
    expect(reportRangeSchema.safeParse({ from: '2026-02-30', to: '2026-03-01' }).success).toBe(false);
  });

  it('textos libres tienen un máximo, con mensaje en español', () => {
    const long = (n: number) => 'a'.repeat(n);
    const msgs = (r: { success: boolean; error?: { issues: { message: string }[] } }) => r.error?.issues.map((i) => i.message) ?? [];
    const order = (over: Record<string, unknown>, customer: Record<string, unknown> = {}) =>
      createOrderSchema.safeParse({ ...valid, ...over, customer: { ...valid.customer, ...customer } });
    expect(order({}, { name: long(120) }).success).toBe(true);
    expect(msgs(order({}, { name: long(121) }))).toContain('El nombre puede tener hasta 120 caracteres');
    expect(order({}, { note: long(500) }).success).toBe(true);
    expect(msgs(order({}, { note: long(501) }))).toContain('La nota puede tener hasta 500 caracteres');
    expect(order({ deliveryAddress: long(300) }).success).toBe(true);
    expect(msgs(order({ deliveryAddress: long(301) }))).toContain('La dirección puede tener hasta 300 caracteres');
    expect(order({ comment: long(500) }).success).toBe(true);
    expect(msgs(order({ comment: long(501) }))).toContain('El comentario puede tener hasta 500 caracteres');
    expect(voidSchema.safeParse({ orderId: uuid, reason: long(300) }).success).toBe(true);
    expect(msgs(voidSchema.safeParse({ orderId: uuid, reason: long(301) }))).toContain('El motivo puede tener hasta 300 caracteres');
    expect(orderFiltersSchema.safeParse({ search: long(100) }).success).toBe(true);
    expect(msgs(orderFiltersSchema.safeParse({ search: long(101) }))).toContain('La búsqueda puede tener hasta 100 caracteres');
    expect(msgs(productSchema.safeParse({ name: long(121), kind: 'flavor', price: 100 }))).toContain('El nombre puede tener hasta 120 caracteres');
    expect(msgs(optionSchema.safeParse({ kind: 'topping', name: long(121), price: 100 }))).toContain('El nombre puede tener hasta 120 caracteres');
    expect(msgs(userCreateSchema.safeParse({ name: long(121), email: 'a@b.pe', password: 'canela-12345', role: 'sales' }))).toContain(
      'El nombre puede tener hasta 120 caracteres',
    );
  });

  it('voidSchema rechaza un motivo en blanco', () => {
    expect(voidSchema.safeParse({ orderId: uuid, reason: '  ' }).success).toBe(false);
    expect(voidSchema.safeParse({ orderId: uuid, reason: 'Cliente canceló' }).success).toBe(true);
  });

  it('paymentSchema y deliverySchema validan estados', () => {
    expect(paymentSchema.safeParse({ orderId: uuid, status: 'paid' }).success).toBe(true);
    expect(paymentSchema.safeParse({ orderId: uuid, status: 'nope' }).success).toBe(false);
    expect(deliverySchema.safeParse({ orderId: uuid, status: 'on_the_way' }).success).toBe(true);
    expect(deliverySchema.safeParse({ orderId: uuid, status: 'x' }).success).toBe(false);
  });

  it('orderFiltersSchema: openOrFrom (R20) debe ser una fecha real', () => {
    expect(orderFiltersSchema.safeParse({ openOrFrom: '2026-12-23' }).data).toEqual({ openOrFrom: '2026-12-23' });
    expect(orderFiltersSchema.safeParse({ openOrFrom: '23/12/2026' }).success).toBe(false);
    expect(orderFiltersSchema.safeParse({ openOrFrom: '2026-02-30' }).success).toBe(false);
  });

  it('orderFiltersSchema acepta filtros opcionales', () => {
    expect(orderFiltersSchema.safeParse({}).success).toBe(true);
    expect(orderFiltersSchema.safeParse({ deliveryFrom: '2026-12-01', payment: 'paid' }).success).toBe(true);
    expect(orderFiltersSchema.safeParse({ payment: 'zzz' }).success).toBe(false);
  });

  it('productSchema: monto entero >= 0; caja con tamaño', () => {
    expect(productSchema.safeParse({ name: 'Clásico', kind: 'flavor', price: 1200 }).success).toBe(true);
    expect(productSchema.safeParse({ name: 'Clásico', kind: 'flavor', price: -1 }).success).toBe(false);
    expect(productSchema.safeParse({ name: 'Caja', kind: 'box', price: 4000, boxSize: 4 }).success).toBe(true);
  });

  it('optionSchema valida tipo y precio', () => {
    expect(optionSchema.safeParse({ kind: 'topping', name: 'Nuez', price: 100 }).success).toBe(true);
    expect(optionSchema.safeParse({ kind: 'otro', name: 'Nuez', price: 100 }).success).toBe(false);
  });

  it('userCreateSchema exige contraseña de 10+ caracteres y correo', () => {
    const u = { name: 'Luis', email: 'luis@belrolls.pe', password: '1234567890', role: 'sales' };
    expect(userCreateSchema.safeParse(u).success).toBe(true);
    expect(userCreateSchema.safeParse({ ...u, password: '123456789' }).success).toBe(false);
    expect(userCreateSchema.safeParse({ ...u, email: 'luis' }).success).toBe(false);
  });
});
