import { z } from 'astro/zod';
import { isValidDni, normalizePhone } from '../domain/phone';
import { exceedsYears, RANGE_TOO_LONG } from '../domain/time';

// Máximos de los textos libres (la base usa `text` sin límite: estos son los únicos topes).
const MAX = { name: 120, address: 300, note: 500, reason: 300, search: 100 } as const;
const name = z.string().trim().max(MAX.name, `El nombre puede tener hasta ${MAX.name} caracteres`);

// Fecha real en formato YYYY-MM-DD (rechaza 2026-02-30).
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener el formato AAAA-MM-DD')
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, 'La fecha no es válida');

const cents = z.number().int('El monto debe ser entero').min(0, 'El monto no puede ser negativo');
const qty = z.number().int('La cantidad debe ser entera').min(1, 'La cantidad mínima es 1');
const id = z.string().trim().min(1, 'Falta el identificador');
const uuid = z.string().uuid('Identificador no válido');

const phone = z
  .string()
  .transform((value, ctx) => {
    const normalized = normalizePhone(value);
    if (!normalized) {
      ctx.addIssue({ code: 'custom', message: 'El teléfono debe tener 9 dígitos' });
      return z.NEVER;
    }
    return normalized;
  });

export const paymentMethodSchema = z.enum(['yape', 'plin', 'rappi', 'cash', 'transfer']);
export const paymentStatusSchema = z.enum(['pending', 'paid']);
export const deliveryStatusSchema = z.enum(['pending', 'on_the_way', 'delivered']);

// DNI y nota tienen tres estados (R8): omitido = conservar, '' o null = borrar, valor = fijar.
// `.optional()` deja pasar `undefined` sin convertirlo en null ni en ''.
const customerSchema = z.object({
  phone,
  name: name.min(1, 'Falta el nombre del cliente'),
  dni: z
    .string()
    .nullable()
    .optional()
    .refine((v) => v == null || v === '' || isValidDni(v), 'El DNI debe tener 8 dígitos'),
  note: z.string().max(MAX.note, `La nota puede tener hasta ${MAX.note} caracteres`).nullable().optional(),
});

// `unitPrice` es opcional (R9): si falta, el servidor calcula el precio de lista.
const lineSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('flavor'), productId: id, qty, unitPrice: cents.optional() }),
  z.object({
    kind: z.literal('custom_roll'),
    productId: id,
    qty,
    unitPrice: cents.optional(),
    fillingId: id,
    coverId: id,
    toppingIds: z.array(id),
  }),
  z.object({
    kind: z.literal('box'),
    productId: id,
    qty,
    unitPrice: cents.optional(),
    flavors: z.array(z.object({ productId: id, qty })).min(1, 'La caja necesita sabores'),
  }),
]);

export const createOrderSchema = z.object({
  customer: customerSchema,
  saveAddress: z.boolean(),
  deliveryDate: day,
  deliveryAddress: z
    .string()
    .trim()
    .min(1, 'Falta la dirección de entrega')
    .max(MAX.address, `La dirección puede tener hasta ${MAX.address} caracteres`),
  comment: z.string().max(MAX.note, `El comentario puede tener hasta ${MAX.note} caracteres`).nullable().optional(),
  paymentMethod: paymentMethodSchema,
  paymentStatus: paymentStatusSchema,
  lines: z.array(lineSchema).min(1, 'El pedido necesita al menos una línea'),
});

// El pago cambia con su propia acción: al editar no se manda paymentStatus.
export const editOrderSchema = z.object({
  orderId: uuid,
  input: createOrderSchema.omit({ paymentStatus: true }),
});

export const orderIdSchema = z.object({ orderId: uuid });
export const paymentSchema = z.object({ orderId: uuid, status: paymentStatusSchema });
export const deliverySchema = z.object({ orderId: uuid, status: deliveryStatusSchema });
export const voidSchema = z.object({
  orderId: uuid,
  reason: z
    .string()
    .trim()
    .min(1, 'Escribe el motivo')
    .max(MAX.reason, `El motivo puede tener hasta ${MAX.reason} caracteres`),
});

export const orderNumberSchema = z.object({ number: z.number().int().min(1) });
export const phoneLookupSchema = z.object({ phone: z.string() });

export const orderFiltersSchema = z.object({
  deliveryFrom: day.optional(),
  deliveryTo: day.optional(),
  openOrFrom: day.optional(),
  payment: paymentStatusSchema.optional(),
  delivery: deliveryStatusSchema.optional(),
  createdBy: z.string().optional(),
  search: z.string().trim().max(MAX.search, `La búsqueda puede tener hasta ${MAX.search} caracteres`).optional(),
});

export const productSchema = z.object({
  id: id.optional(),
  name: name.min(1, 'El nombre no puede estar vacío'),
  kind: z.enum(['flavor', 'custom_roll', 'box']),
  price: cents,
  boxSize: z.number().int().min(1).nullable().optional(),
});

export const optionSchema = z.object({
  kind: z.enum(['filling', 'cover', 'topping']),
  id: id.optional(),
  name: name.min(1, 'El nombre no puede estar vacío'),
  price: cents,
});

export const productVisibleSchema = z.object({ id, visible: z.boolean() });
export const optionVisibleSchema = z.object({
  kind: z.enum(['filling', 'cover', 'topping']),
  id,
  visible: z.boolean(),
});

export const userCreateSchema = z.object({
  name: name.min(1, 'Falta el nombre'),
  email: z.string().trim().email('El correo no es válido'),
  password: z
    .string()
    .min(10, 'La contraseña debe tener al menos 10 caracteres')
    .max(128, 'La contraseña es demasiado larga'),
  role: z.enum(['admin', 'sales', 'logistics']),
});
export const userRoleSchema = z.object({ userId: id, role: z.enum(['admin', 'sales', 'logistics']) });
export const userActiveSchema = z.object({ userId: id, active: z.boolean() });
export const userPasswordSchema = z.object({
  userId: id,
  password: userCreateSchema.shape.password,
});

export const reportRangeSchema = z
  .object({ from: day, to: day })
  .refine((r) => r.from <= r.to, { message: 'La fecha inicial es posterior a la final', path: ['from'] })
  .refine((r) => !exceedsYears(r.from, r.to), { message: RANGE_TOO_LONG, path: ['to'] });
