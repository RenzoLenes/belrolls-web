import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { catalog } from '../../../src/data/catalog';
import type { Actor, LineInput } from '../../../src/domain/types';
import { seedCatalog } from '../../../src/server/catalog/seed';
import { findCustomerByPhone } from '../../../src/server/customers/repo';
import type { Db } from '../../../src/server/db/client';
import { builderOptions, products } from '../../../src/server/db/schema';
import { and } from 'drizzle-orm';
import {
  createOrder,
  editOrder,
  findCustomerFor,
  getOrderFor,
  listOrdersFor,
  salesToday,
  setDelivery,
  setPayment,
  voidOrder,
  type CreateOrderInput,
} from '../../../src/server/orders/service';
import { createTestDb, insertUser } from '../../helpers/test-db';

const t = (iso: string) => new Date(iso);

// 23-dic 15:00 en Lima
const DELIVERED_AT = t('2026-12-23T20:00:00Z');
// 23-dic 23:55 en Lima: mismo día
const SAME_DAY = t('2026-12-24T04:55:00Z');
// 24-dic 00:05 en Lima: día siguiente
const NEXT_DAY = t('2026-12-24T05:05:00Z');

let phoneSeq = 900100000;
const nextPhone = () => String(phoneSeq++);

const flavorLine = (qty = 1, unitPrice?: number): LineInput => ({ kind: 'flavor', productId: 'clasico', qty, unitPrice });

function makeInput(over: Partial<CreateOrderInput> = {}): CreateOrderInput {
  return {
    customer: { phone: nextPhone(), name: 'Rosa', dni: null, note: null },
    saveAddress: false,
    deliveryDate: '2026-12-24',
    deliveryAddress: 'Av. Lima 123',
    comment: null,
    paymentMethod: 'yape',
    paymentStatus: 'pending',
    lines: [flavorLine()],
    ...over,
  };
}

describe('servicio de pedidos', () => {
  let db: Db;
  let close: () => Promise<void>;
  let admin: Actor;
  let seller: Actor;
  let seller2: Actor;
  let logi: Actor;
  const input = makeInput();

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    admin = await insertUser(db, 'admin', 'Admin');
    seller = await insertUser(db, 'sales', 'Ana');
    seller2 = await insertUser(db, 'sales', 'Beto');
    logi = await insertUser(db, 'logistics', 'Lucho');
    await seedCatalog(db, catalog);
  });
  afterAll(() => close());

  const newOrder = (over: Partial<CreateOrderInput> = {}, by: Actor = seller, now?: Date) =>
    createOrder(db, by, makeInput(over), now);

  describe('permisos por rol (spec §3)', () => {
    it('logística no registra, no edita, no marca pago, no anula ni busca clientes', async () => {
      const r = await newOrder();
      await expect(createOrder(db, logi, input)).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'No tienes permiso para registrar pedidos',
      });
      await expect(editOrder(db, logi, r.id, input)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(setPayment(db, logi, r.id, 'paid')).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'No tienes permiso para marcar el pago',
      });
      await expect(voidOrder(db, logi, r.id, 'cliente canceló')).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'No tienes permiso para anular pedidos',
      });
      await expect(findCustomerFor(db, logi, '933632662')).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(salesToday(db, logi)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      // Nada cambió
      const d = await getOrderFor(db, admin, r.number);
      expect(d).toMatchObject({ payment: 'pending', voidedAt: null });
      expect(d.events.map((e) => e.type)).toEqual(['created']);
    });

    it('logística sí cambia la entrega', async () => {
      const r = await newOrder();
      await expect(setDelivery(db, logi, r.id, 'on_the_way')).resolves.toMatchObject({ delivery: 'on_the_way' });
    });

    it('ventas no edita un entregado; admin sí', async () => {
      const r = await createOrder(db, seller, { ...input, lines: [flavorLine(2, 1400)] });
      await setDelivery(db, seller, r.id, 'delivered', DELIVERED_AT);
      await expect(editOrder(db, seller, r.id, input)).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'No tienes permiso para editar un pedido entregado',
      });
      await expect(editOrder(db, admin, r.id, input)).resolves.toBeDefined();
    });

    it('regresar un entregado: ventas y logística solo el mismo día en Lima; admin siempre', async () => {
      const a = await newOrder();
      await setDelivery(db, seller, a.id, 'delivered', DELIVERED_AT);
      await expect(setDelivery(db, seller, a.id, 'on_the_way', SAME_DAY)).resolves.toMatchObject({
        delivery: 'on_the_way',
        deliveredAt: null,
      });

      const b = await newOrder();
      await setDelivery(db, seller, b.id, 'delivered', DELIVERED_AT);
      await expect(setDelivery(db, logi, b.id, 'pending', SAME_DAY)).resolves.toMatchObject({
        delivery: 'pending',
        deliveredAt: null,
      });

      const c = await newOrder();
      await setDelivery(db, seller, c.id, 'delivered', DELIVERED_AT);
      await expect(setDelivery(db, seller, c.id, 'on_the_way', NEXT_DAY)).rejects.toMatchObject({
        code: 'FORBIDDEN',
        message: 'No tienes permiso para regresar un pedido que se entregó otro día',
      });
      await expect(setDelivery(db, logi, c.id, 'on_the_way', NEXT_DAY)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(setDelivery(db, admin, c.id, 'pending', t('2027-01-15T12:00:00Z'))).resolves.toMatchObject({
        delivery: 'pending',
        deliveredAt: null,
      });
    });

    it('marcar entregado guarda delivered_at = now', async () => {
      const r = await newOrder();
      await expect(setDelivery(db, seller, r.id, 'delivered', DELIVERED_AT)).resolves.toMatchObject({
        delivery: 'delivered',
        deliveredAt: DELIVERED_AT,
      });
    });

    it('pedido que no existe → NOT_FOUND', async () => {
      const missing = '00000000-0000-0000-0000-000000000000';
      await expect(setPayment(db, seller, missing, 'paid')).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(getOrderFor(db, seller, 999999)).rejects.toMatchObject({
        code: 'NOT_FOUND',
        message: 'El pedido #999999 no existe',
      });
    });
  });

  describe('precios del servidor', () => {
    it('recalcula el total; unitPrice del cliente solo cambia el precio cobrado', async () => {
      const r = await createOrder(db, seller, { ...input, lines: [{ kind: 'flavor', productId: 'clasico', qty: 2, unitPrice: 1400 }] });
      expect(r.total).toBe(2800);
      expect((await getOrderFor(db, admin, r.number)).items[0]).toMatchObject({ listUnitPrice: 1600, unitPrice: 1400 });
    });

    it('sin unitPrice cobra el precio de lista; rol armado y caja guardan opciones y sabores', async () => {
      const r = await newOrder({
        lines: [
          flavorLine(1),
          { kind: 'custom_roll', productId: 'rol-armado', qty: 2, fillingId: 'manjar', coverId: 'nutella', toppingIds: ['fresas'] },
          { kind: 'box', productId: 'caja-24-mini', qty: 1, flavors: [{ productId: 'clasico', qty: 20 }, { productId: 'nutella', qty: 4 }] },
        ],
      });
      // 1600 + 2 × (1600 + 0 + 250 + 0) + 6500
      expect(r.total).toBe(1600 + 2 * 1850 + 6500);
      const d = await getOrderFor(db, admin, r.number);
      expect(d.total).toBe(r.total);
      expect(d.items[1]).toMatchObject({
        productName: 'Rol armado',
        listUnitPrice: 1850,
        unitPrice: 1850,
        options: [
          { kind: 'filling', optionId: 'manjar', name: 'Manjar', price: 0 },
          { kind: 'cover', optionId: 'nutella', name: 'Nutella', price: 250 },
          { kind: 'topping', optionId: 'fresas', name: 'Fresas', price: 0 },
        ],
      });
      expect(d.items[2]).toMatchObject({
        listUnitPrice: 6500,
        flavors: [
          { productId: 'clasico', name: 'Clásico', qty: 20 },
          { productId: 'nutella', name: 'Nutella', qty: 4 },
        ],
      });
    });
  });

  describe('datos que llegan', () => {
    it('rechaza teléfono, DNI, fecha, líneas vacías y caja que no suma', async () => {
      await expect(newOrder({ customer: { phone: '93363266', name: 'X' } })).rejects.toMatchObject({
        code: 'INVALID',
        message: 'El teléfono debe tener 9 dígitos',
      });
      await expect(newOrder({ customer: { phone: '933632662', name: 'X', dni: '1234567' } })).rejects.toMatchObject({
        code: 'INVALID',
        message: 'El DNI tiene 8 dígitos',
      });
      await expect(newOrder({ deliveryDate: '24/12/2026' })).rejects.toMatchObject({ code: 'INVALID' });
      await expect(newOrder({ deliveryDate: '2026-02-30' })).rejects.toMatchObject({ code: 'INVALID' });
      await expect(newOrder({ lines: [] })).rejects.toMatchObject({ code: 'INVALID', message: 'El pedido no tiene productos' });
      await expect(
        newOrder({ lines: [{ kind: 'box', productId: 'caja-24-mini', qty: 1, flavors: [{ productId: 'clasico', qty: 16 }] }] }),
      ).rejects.toMatchObject({ code: 'INVALID', message: 'La caja lleva 24 roles y elegiste 16' });
      await expect(newOrder({ lines: [flavorLine(1, -5)] })).rejects.toMatchObject({ code: 'INVALID' });
      await expect(newOrder({ deliveryAddress: '   ' })).rejects.toMatchObject({ code: 'INVALID' });
      await expect(newOrder({ customer: { phone: nextPhone(), name: '  ' } })).rejects.toMatchObject({ code: 'INVALID' });
      await expect(newOrder({ paymentMethod: 'bitcoin' as never })).rejects.toMatchObject({ code: 'INVALID' });
    });

    it('un producto oculto no se puede vender', async () => {
      await db.update(products).set({ visible: false }).where(eq(products.id, 'limon'));
      await expect(newOrder({ lines: [{ kind: 'flavor', productId: 'limon', qty: 1 }] })).rejects.toMatchObject({
        code: 'INVALID',
        message: 'Producto desconocido',
      });
      await db.update(products).set({ visible: true }).where(eq(products.id, 'limon'));
    });

    it('normaliza el teléfono; DNI vacío cuenta como ausente', async () => {
      const r = await newOrder({ customer: { phone: '933 632 662', name: 'Camila', dni: '' } });
      const d = await getOrderFor(db, admin, r.number);
      expect(d.customer).toMatchObject({ phone: '+51933632662', dni: null, name: 'Camila' });
      await expect(findCustomerFor(db, seller, '+51 933-632-662')).resolves.toMatchObject({ id: d.customer.id });
      await expect(findCustomerFor(db, seller, '123')).rejects.toMatchObject({ code: 'INVALID' });
      await expect(findCustomerFor(db, seller, '911111111')).resolves.toBeNull();
    });

    it('findCustomerFor cuenta los pedidos anteriores del cliente, sin los anulados', async () => {
      const phone = nextPhone();
      await newOrder({ customer: { phone, name: 'Elsa' } });
      const second = await newOrder({ customer: { phone, name: 'Elsa' } });
      await newOrder({ customer: { phone, name: 'Elsa' } });
      await voidOrder(db, admin, second.id, 'Pedido duplicado');
      await expect(findCustomerFor(db, seller, phone)).resolves.toMatchObject({ name: 'Elsa', orderCount: 2 });
    });

    it('cliente nuevo toma la dirección del pedido; uno existente solo con saveAddress', async () => {
      const phone = nextPhone();
      await newOrder({ customer: { phone, name: 'Dora' }, deliveryAddress: 'Calle 1', saveAddress: false });
      expect((await findCustomerByPhone(db, `+51${phone}`))!.address).toBe('Calle 1');
      await newOrder({ customer: { phone, name: 'Dora' }, deliveryAddress: 'Calle 2', saveAddress: false });
      expect((await findCustomerByPhone(db, `+51${phone}`))!.address).toBe('Calle 1');
      await newOrder({ customer: { phone, name: 'Dora' }, deliveryAddress: 'Calle 3', saveAddress: true });
      expect((await findCustomerByPhone(db, `+51${phone}`))!.address).toBe('Calle 3');
    });
  });

  describe('pedido anulado (Review Focus 2)', () => {
    it('pagar, entregar, editar o anular de nuevo → CONFLICT para todos', async () => {
      const r2 = await newOrder();
      await voidOrder(db, seller, r2.id, 'cliente canceló');
      const conflict = { code: 'CONFLICT', message: `El pedido #${r2.number} está anulado` };
      await expect(setPayment(db, admin, r2.id, 'paid')).rejects.toMatchObject(conflict);
      await expect(setPayment(db, seller, r2.id, 'paid')).rejects.toMatchObject(conflict);
      await expect(setDelivery(db, seller, r2.id, 'on_the_way')).rejects.toMatchObject(conflict);
      await expect(setDelivery(db, admin, r2.id, 'delivered')).rejects.toMatchObject(conflict);
      await expect(setDelivery(db, logi, r2.id, 'on_the_way')).rejects.toMatchObject(conflict);
      await expect(editOrder(db, admin, r2.id, input)).rejects.toMatchObject(conflict);
      await expect(editOrder(db, seller, r2.id, input)).rejects.toMatchObject(conflict);
      await expect(voidOrder(db, admin, r2.id, 'otra vez')).rejects.toMatchObject(conflict);
      // Mismo estado que ya tiene: igual CONFLICT, no un no-op silencioso
      await expect(setPayment(db, admin, r2.id, 'pending')).rejects.toMatchObject(conflict);
      // El rol que nunca puede hacer la acción recibe FORBIDDEN antes que CONFLICT
      await expect(setPayment(db, logi, r2.id, 'paid')).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(editOrder(db, logi, r2.id, input)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(voidOrder(db, logi, r2.id, 'otra vez')).rejects.toMatchObject({ code: 'FORBIDDEN' });

      const d = await getOrderFor(db, admin, r2.number);
      expect(d).toMatchObject({ payment: 'pending', delivery: 'pending', voidReason: 'cliente canceló', voidedBy: seller.id });
      expect(d.voidedAt).toBeInstanceOf(Date);
      expect(d.events.map((e) => e.type)).toEqual(['created', 'voided']);
    });

    it('anular exige un motivo de al menos 3 caracteres sin espacios', async () => {
      const r = await newOrder();
      await expect(voidOrder(db, seller, r.id, '  ab  ')).rejects.toMatchObject({ code: 'INVALID' });
      await expect(voidOrder(db, seller, r.id, '')).rejects.toMatchObject({ code: 'INVALID' });
      await expect(voidOrder(db, seller, r.id, '  sin stock  ')).resolves.toMatchObject({ id: r.id });
      expect((await getOrderFor(db, admin, r.number)).voidReason).toBe('sin stock');
    });
  });

  describe('mismo estado (Review Focus 5)', () => {
    it('pedir el estado que ya tiene no crea otro evento ni falla', async () => {
      const r3 = await newOrder();
      await setPayment(db, seller, r3.id, 'paid');
      await expect(setPayment(db, seller, r3.id, 'paid')).resolves.toMatchObject({ payment: 'paid' });
      expect((await getOrderFor(db, admin, r3.number)).events.filter((e) => e.type === 'payment')).toHaveLength(1);

      await setDelivery(db, seller, r3.id, 'delivered', DELIVERED_AT);
      await expect(setDelivery(db, seller, r3.id, 'delivered', SAME_DAY)).resolves.toMatchObject({ deliveredAt: DELIVERED_AT });
      // Incluso un día después: no es un regreso, no exige permiso
      await expect(setDelivery(db, seller, r3.id, 'delivered', NEXT_DAY)).resolves.toMatchObject({ delivery: 'delivered' });
      expect((await getOrderFor(db, admin, r3.number)).events.filter((e) => e.type === 'delivery')).toHaveLength(1);
    });

    it('dos toques a la vez crean un solo evento', async () => {
      const r = await newOrder();
      await Promise.all([setPayment(db, seller, r.id, 'paid'), setPayment(db, seller, r.id, 'paid')]);
      expect((await getOrderFor(db, admin, r.number)).events.filter((e) => e.type === 'payment')).toHaveLength(1);
    });
  });

  describe('eventos', () => {
    it('cada escritura registra su evento con antes y después', async () => {
      const r = await newOrder({}, seller, t('2026-12-23T15:00:00Z'));
      await setPayment(db, seller, r.id, 'paid', t('2026-12-23T16:00:00Z'));
      await setDelivery(db, logi, r.id, 'on_the_way', t('2026-12-23T17:00:00Z'));
      await editOrder(db, seller, r.id, makeInput({ deliveryAddress: 'Nueva 9', lines: [flavorLine(3)] }), t('2026-12-23T18:00:00Z'));
      await voidOrder(db, admin, r.id, 'duplicado', t('2026-12-23T19:00:00Z'));
      const d = await getOrderFor(db, admin, r.number);
      expect(d.events.map((e) => [e.type, e.actorId])).toEqual([
        ['created', seller.id],
        ['payment', seller.id],
        ['delivery', logi.id],
        ['edited', seller.id],
        ['voided', admin.id],
      ]);
      expect(d.events[0]!.after).toEqual({ number: r.number, total: 1600 });
      expect(d.events[1]).toMatchObject({ before: { payment: 'pending' }, after: { payment: 'paid' } });
      expect(d.events[2]).toMatchObject({ before: { delivery: 'pending' }, after: { delivery: 'on_the_way' } });
      expect(d.events[3]!.before).toMatchObject({ deliveryAddress: 'Av. Lima 123', itemsSummary: '1× Clásico', total: 1600 });
      expect(d.events[3]!.after).toMatchObject({ deliveryAddress: 'Nueva 9', itemsSummary: '3× Clásico', total: 4800 });
      expect(d.events[4]!.after).toEqual({ reason: 'duplicado' });
      expect(d.events[1]!.at).toEqual(t('2026-12-23T16:00:00Z'));
    });

    it('R22: el evento «edited» guarda las líneas cobradas antes y después', async () => {
      const r = await newOrder({ lines: [flavorLine(2, 1200)] });
      await editOrder(db, seller, r.id, makeInput({ lines: [flavorLine(3, 1600)] }));
      const d = await getOrderFor(db, admin, r.number);
      const edited = d.events.find((e) => e.type === 'edited')!;
      const item = { productId: 'clasico', name: 'Clásico', kind: 'flavor', listUnitPrice: 1600 };
      // Antes: el precio cobrado a mano (S/ 12), que replaceItems ya borró de order_items.
      expect((edited.before as { items: unknown }).items).toEqual([{ ...item, qty: 2, unitPrice: 1200 }]);
      expect((edited.after as { items: unknown }).items).toEqual([{ ...item, qty: 3, unitPrice: 1600 }]);
      expect(d.items).toMatchObject([{ qty: 3, unitPrice: 1600 }]);
    });

    it('editar recalcula, cambia de cliente y no toca el estado de pago', async () => {
      const r = await newOrder({ paymentStatus: 'paid' });
      const phone = nextPhone();
      // Llega el formulario completo del POS, con paymentStatus incluido: se ignora.
      const form: CreateOrderInput = makeInput({
        customer: { phone, name: 'Otra clienta', dni: '12345678' },
        lines: [flavorLine(2, 1000)],
        comment: 'sin pasas',
        paymentStatus: 'pending',
      });
      const d = await editOrder(db, seller, r.id, form);
      expect(d).toMatchObject({ total: 2000, comment: 'sin pasas', payment: 'paid', customerPhone: `+51${phone}` });
      expect(d.customer).toMatchObject({ name: 'Otra clienta', dni: '12345678', address: 'Av. Lima 123' });
      await expect(editOrder(db, seller, r.id, makeInput({ lines: [] }))).rejects.toMatchObject({ code: 'INVALID' });
    });
  });

  describe('fix R7: logística no recibe el DNI', () => {
    it('getOrderFor: logística ve dni null; admin y ventas ven el guardado', async () => {
      const r = await newOrder({ customer: { phone: nextPhone(), name: 'Con DNI', dni: '87654321' } });
      expect((await getOrderFor(db, logi, r.number)).customer.dni).toBeNull();
      expect((await getOrderFor(db, admin, r.number)).customer.dni).toBe('87654321');
      expect((await getOrderFor(db, seller, r.number)).customer.dni).toBe('87654321');
      const list = await listOrdersFor(db, logi, {});
      expect(JSON.stringify(list)).not.toContain('87654321');
    });
  });

  describe('fix R8: dni y nota omitidos se conservan', () => {
    it('undefined conserva; vacío o null borra; un valor reemplaza', async () => {
      const phone = nextPhone();
      const r = await newOrder({ customer: { phone, name: 'Nora', dni: '11223344', note: 'tocar timbre' } });
      // Crear otro pedido sin dni ni nota
      await newOrder({ customer: { phone, name: 'Nora' } });
      expect(await findCustomerByPhone(db, `+51${phone}`)).toMatchObject({ dni: '11223344', note: 'tocar timbre' });
      // Editar sin dni ni nota
      await editOrder(db, seller, r.id, makeInput({ customer: { phone, name: 'Nora' } }));
      expect(await findCustomerByPhone(db, `+51${phone}`)).toMatchObject({ dni: '11223344', note: 'tocar timbre' });
      // Un valor reemplaza
      await newOrder({ customer: { phone, name: 'Nora', note: 'portón verde' } });
      expect(await findCustomerByPhone(db, `+51${phone}`)).toMatchObject({ dni: '11223344', note: 'portón verde' });
      // Vacío o null borra
      await editOrder(db, seller, r.id, makeInput({ customer: { phone, name: 'Nora', dni: '', note: null } }));
      expect(await findCustomerByPhone(db, `+51${phone}`)).toMatchObject({ dni: null, note: null });
    });
  });

  describe('fix R9: editar no vuelve a poner precio a las líneas que no cambian', () => {
    const roll: LineInput = { kind: 'custom_roll', productId: 'rol-armado', qty: 1, fillingId: 'manjar', coverId: 'nutella', toppingIds: ['fresas'] };

    it('producto oculto después de la venta: editar la dirección funciona y los precios quedan', async () => {
      const r = await newOrder({ lines: [{ kind: 'flavor', productId: 'tres-leches', qty: 2, unitPrice: 1500 }, roll] });
      const before = await getOrderFor(db, admin, r.number);
      await db.update(products).set({ visible: false }).where(eq(products.id, 'tres-leches'));
      await db.update(builderOptions).set({ visible: false }).where(and(eq(builderOptions.kind, 'cover'), eq(builderOptions.id, 'nutella')));
      try {
        const d = await editOrder(db, seller, r.id, makeInput({
          deliveryAddress: 'Otra dirección 5',
          lines: [{ kind: 'flavor', productId: 'tres-leches', qty: 2 }, roll],
        }));
        expect(d.deliveryAddress).toBe('Otra dirección 5');
        expect(d.items).toEqual(before.items);
        expect(d.total).toBe(before.total);
        // Agregar el producto oculto como línea nueva sigue fallando
        await expect(editOrder(db, seller, r.id, makeInput({
          lines: [{ kind: 'flavor', productId: 'tres-leches', qty: 2 }, roll, { kind: 'flavor', productId: 'tres-leches', qty: 1 }],
        }))).rejects.toMatchObject({ code: 'INVALID', message: 'Producto desconocido' });
        // Cambiar la opción oculta por otra combinación tampoco pasa con la opción oculta
        await expect(editOrder(db, seller, r.id, makeInput({
          lines: [{ ...roll, toppingIds: [] } as LineInput],
        }))).rejects.toMatchObject({ code: 'INVALID', message: 'Opción desconocida' });
      } finally {
        await db.update(products).set({ visible: true }).where(eq(products.id, 'tres-leches'));
        await db.update(builderOptions).set({ visible: true }).where(and(eq(builderOptions.kind, 'cover'), eq(builderOptions.id, 'nutella')));
      }
    });

    it('precio de lista cambiado después de la venta: editar la fecha conserva el precio viejo', async () => {
      const r = await newOrder({ lines: [{ kind: 'flavor', productId: 'chispas-fudge', qty: 3 }] });
      const old = (await getOrderFor(db, admin, r.number)).items[0]!;
      const [{ price }] = await db.select({ price: products.price }).from(products).where(eq(products.id, 'chispas-fudge'));
      await db.update(products).set({ price: price + 500 }).where(eq(products.id, 'chispas-fudge'));
      try {
        const d = await editOrder(db, seller, r.id, makeInput({ deliveryDate: '2026-12-30', lines: [{ kind: 'flavor', productId: 'chispas-fudge', qty: 3 }] }));
        expect(d.deliveryDate).toBe('2026-12-30');
        expect(d.items[0]).toMatchObject({ listUnitPrice: old.listUnitPrice, unitPrice: old.unitPrice });
        expect(d.total).toBe(3 * old.unitPrice);
        // Si el cliente manda otro precio cobrado, ese manda; la lista sigue siendo la vieja
        const e = await editOrder(db, seller, r.id, makeInput({ lines: [{ kind: 'flavor', productId: 'chispas-fudge', qty: 3, unitPrice: 1000 }] }));
        expect(e.items[0]).toMatchObject({ listUnitPrice: old.listUnitPrice, unitPrice: 1000 });
        expect(e.total).toBe(3000);
        // Una línea nueva del mismo producto toma el precio de lista actual
        const f = await editOrder(db, seller, r.id, makeInput({
          lines: [{ kind: 'flavor', productId: 'chispas-fudge', qty: 3, unitPrice: 1000 }, { kind: 'flavor', productId: 'chispas-fudge', qty: 1 }],
        }));
        expect(f.items[1]).toMatchObject({ listUnitPrice: price + 500, unitPrice: price + 500 });
        expect(f.total).toBe(3000 + price + 500);
      } finally {
        await db.update(products).set({ price }).where(eq(products.id, 'chispas-fudge'));
      }
    });
  });

  describe('lista y detalle', () => {
    it('logística ve el entregado de hoy y no el anulado ni el de ayer', async () => {
      const day = '2027-04-10';
      const pending = await newOrder({ deliveryDate: day });
      const today = await newOrder({ deliveryDate: day });
      await setDelivery(db, logi, today.id, 'delivered', t('2027-04-10T20:00:00Z'));
      const yesterday = await newOrder({ deliveryDate: day });
      await setDelivery(db, logi, yesterday.id, 'delivered', t('2027-04-09T20:00:00Z'));
      const voided = await newOrder({ deliveryDate: day });
      await voidOrder(db, seller, voided.id, 'cliente canceló');

      const now = t('2027-04-11T02:00:00Z'); // 10-abr 21:00 en Lima
      const ids = (await listOrdersFor(db, logi, { deliveryFrom: day, deliveryTo: day }, now)).map((o) => o.id);
      expect(ids).toContain(pending.id);
      expect(ids).toContain(today.id);
      expect(ids).not.toContain(yesterday.id);
      expect(ids).not.toContain(voided.id);
      // Aunque mande includeVoided por su cuenta
      const forced = await listOrdersFor(db, logi, { deliveryFrom: day, includeVoided: true } as never, now);
      expect(forced.map((o) => o.id)).not.toContain(voided.id);

      for (const who of [seller, admin]) {
        const all = (await listOrdersFor(db, who, { deliveryFrom: day, deliveryTo: day }, now)).map((o) => o.id);
        expect(all).toEqual(expect.arrayContaining([pending.id, today.id, yesterday.id, voided.id]));
      }

      await expect(getOrderFor(db, logi, today.number, now)).resolves.toMatchObject({ id: today.id });
      await expect(getOrderFor(db, logi, pending.number, now)).resolves.toMatchObject({ id: pending.id });
      await expect(getOrderFor(db, logi, voided.number, now)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(getOrderFor(db, logi, yesterday.number, now)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      // Tampoco cambia la entrega de un pedido que no ve
      await expect(setDelivery(db, logi, yesterday.id, 'delivered', now)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(getOrderFor(db, seller, voided.number, now)).resolves.toMatchObject({ id: voided.id });
    });

    it('salesToday cuenta solo pedidos del actor creados hoy en Lima y no anulados', async () => {
      const now = t('2027-05-20T18:00:00Z');
      const seller3 = await insertUser(db, 'sales', 'Cata');
      await newOrder({ lines: [flavorLine(1)] }, seller3, t('2027-05-20T05:00:00Z')); // 00:00 Lima, hoy
      await newOrder({ lines: [flavorLine(2)] }, seller3, t('2027-05-21T04:59:00Z')); // 23:59 Lima, hoy
      await newOrder({ lines: [flavorLine(4)] }, seller3, t('2027-05-20T04:59:00Z')); // ayer en Lima
      const v = await newOrder({ lines: [flavorLine(8)] }, seller3, t('2027-05-20T12:00:00Z'));
      await voidOrder(db, seller3, v.id, 'duplicado');
      await newOrder({ lines: [flavorLine(5)] }, seller2, t('2027-05-20T12:00:00Z')); // otro vendedor
      await expect(salesToday(db, seller3, now)).resolves.toEqual({ count: 2, total: 3 * 1600 });
      await expect(salesToday(db, admin, now)).resolves.toEqual({ count: 0, total: 0 });
    });
  });
});
