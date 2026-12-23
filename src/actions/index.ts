import { defineAction } from 'astro:actions';
import { z } from 'astro/zod';
import { getPanelCatalog, saveOption, saveProduct, setOptionVisible, setProductVisible } from '../server/catalog/service';
import { getDb } from '../server/db/client';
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
} from '../server/orders/service';
import { getReport } from '../server/reports/service';
import { createUser, listUsers, resetPassword, setActive, setRole } from '../server/users/service';
import { requireActor, run } from './errors';
import {
  createOrderSchema,
  deliverySchema,
  editOrderSchema,
  optionSchema,
  optionVisibleSchema,
  orderFiltersSchema,
  orderNumberSchema,
  paymentSchema,
  phoneLookupSchema,
  productSchema,
  productVisibleSchema,
  reportRangeSchema,
  userActiveSchema,
  userCreateSchema,
  userPasswordSchema,
  userRoleSchema,
  voidSchema,
} from './schemas';

// Acciones delgadas: exigir actor, validar (Zod), llamar al servicio y mapear el error.
// Los permisos finos los decide cada servicio.
export const server = {
  orders: {
    create: defineAction({
      input: createOrderSchema,
      handler: (input, ctx) => run(async () => createOrder(getDb(), requireActor(ctx), input)),
    }),
    edit: defineAction({
      input: editOrderSchema,
      handler: ({ orderId, input }, ctx) => run(async () => editOrder(getDb(), requireActor(ctx), orderId, input)),
    }),
    setPayment: defineAction({
      input: paymentSchema,
      handler: ({ orderId, status }, ctx) => run(async () => setPayment(getDb(), requireActor(ctx), orderId, status)),
    }),
    setDelivery: defineAction({
      input: deliverySchema,
      handler: ({ orderId, status }, ctx) =>
        run(async () => setDelivery(getDb(), requireActor(ctx), orderId, status)),
    }),
    void: defineAction({
      input: voidSchema,
      handler: ({ orderId, reason }, ctx) => run(async () => voidOrder(getDb(), requireActor(ctx), orderId, reason)),
    }),
    list: defineAction({
      input: orderFiltersSchema,
      handler: (filters, ctx) => run(async () => listOrdersFor(getDb(), requireActor(ctx), filters)),
    }),
    get: defineAction({
      input: orderNumberSchema,
      handler: ({ number }, ctx) => run(async () => getOrderFor(getDb(), requireActor(ctx), number)),
    }),
    salesToday: defineAction({
      handler: (_input, ctx) => run(async () => salesToday(getDb(), requireActor(ctx))),
    }),
  },
  customers: {
    findByPhone: defineAction({
      input: phoneLookupSchema,
      handler: ({ phone }, ctx) => run(async () => findCustomerFor(getDb(), requireActor(ctx), phone)),
    }),
  },
  catalog: {
    get: defineAction({
      input: z.object({ includeHidden: z.boolean().optional() }).optional(),
      handler: (input, ctx) =>
        run(async () => {
          const actor = requireActor(ctx);
          // Los ocultos solo los ve quien administra el catálogo.
          const includeHidden = actor.role === 'admin' && input?.includeHidden === true;
          return getPanelCatalog(getDb(), { includeHidden });
        }),
    }),
    saveProduct: defineAction({
      input: productSchema,
      handler: (input, ctx) => run(async () => saveProduct(getDb(), requireActor(ctx), input)),
    }),
    setProductVisible: defineAction({
      input: productVisibleSchema,
      handler: ({ id, visible }, ctx) => run(async () => setProductVisible(getDb(), requireActor(ctx), id, visible)),
    }),
    saveOption: defineAction({
      input: optionSchema,
      handler: (input, ctx) => run(async () => saveOption(getDb(), requireActor(ctx), input)),
    }),
    setOptionVisible: defineAction({
      input: optionVisibleSchema,
      handler: ({ kind, id, visible }, ctx) =>
        run(async () => setOptionVisible(getDb(), requireActor(ctx), kind, id, visible)),
    }),
  },
  users: {
    list: defineAction({
      handler: (_input, ctx) => run(async () => listUsers(getDb(), requireActor(ctx))),
    }),
    create: defineAction({
      input: userCreateSchema,
      handler: (input, ctx) => run(async () => createUser(getDb(), requireActor(ctx), input)),
    }),
    setRole: defineAction({
      input: userRoleSchema,
      handler: ({ userId, role }, ctx) => run(async () => setRole(getDb(), requireActor(ctx), userId, role)),
    }),
    setActive: defineAction({
      input: userActiveSchema,
      handler: ({ userId, active }, ctx) => run(async () => setActive(getDb(), requireActor(ctx), userId, active)),
    }),
    resetPassword: defineAction({
      input: userPasswordSchema,
      handler: ({ userId, password }, ctx) =>
        run(async () => resetPassword(getDb(), requireActor(ctx), userId, password)),
    }),
  },
  reports: {
    get: defineAction({
      input: reportRangeSchema,
      handler: (range, ctx) => run(async () => getReport(getDb(), requireActor(ctx), range)),
    }),
  },
};
