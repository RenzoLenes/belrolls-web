import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

// ───────── Better Auth (generado con la CLI `auth generate`, plugin admin) ─────────
export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').default(false).notNull(),
  image: text('image'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
  role: text('role'),
  banned: boolean('banned').default(false),
  banReason: text('ban_reason'),
  banExpires: timestamp('ban_expires'),
});

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at').notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    impersonatedBy: text('impersonated_by'),
  },
  (table) => [index('session_userId_idx').on(table.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at'),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index('account_userId_idx').on(table.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)],
);

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, {
    fields: [session.userId],
    references: [user.id],
  }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, {
    fields: [account.userId],
    references: [user.id],
  }),
}));

// ───────── Dominio del panel (montos en céntimos) ─────────

export const customers = pgTable('customers', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  phone: text('phone').notNull().unique(),
  dni: text('dni'),
  address: text('address').notNull(),
  note: text('note'),
  createdBy: text('created_by').notNull().references(() => user.id),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull(),
});

export const products = pgTable(
  'products',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    kind: text('kind').notNull(),
    price: integer('price').notNull(),
    boxSize: integer('box_size'),
    image: text('image'),
    visible: boolean('visible').notNull().default(true),
    sort: integer('sort').notNull().default(0),
  },
  (t) => [
    check('products_kind_check', sql`${t.kind} in ('flavor', 'custom_roll', 'box')`),
    check('products_price_check', sql`${t.price} >= 0`),
  ],
);

export const builderOptions = pgTable(
  'builder_options',
  {
    kind: text('kind').notNull(),
    id: text('id').notNull(),
    name: text('name').notNull(),
    price: integer('price').notNull(),
    visible: boolean('visible').notNull().default(true),
    sort: integer('sort').notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.kind, t.id] }),
    check('builder_options_kind_check', sql`${t.kind} in ('filling', 'cover', 'topping')`),
    check('builder_options_price_check', sql`${t.price} >= 0`),
  ],
);

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    number: integer('number').notNull().unique().generatedAlwaysAsIdentity(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    deliveryDate: date('delivery_date').notNull(),
    customerId: uuid('customer_id').notNull().references(() => customers.id),
    deliveryAddress: text('delivery_address').notNull(),
    comment: text('comment'),
    paymentMethod: text('payment_method').notNull(),
    paymentStatus: text('payment_status').notNull().default('pending'),
    deliveryStatus: text('delivery_status').notNull().default('pending'),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    voidReason: text('void_reason'),
    voidedBy: text('voided_by').references(() => user.id),
    createdBy: text('created_by').notNull().references(() => user.id),
    total: integer('total').notNull(),
  },
  (t) => [
    index('orders_delivery_date_idx').on(t.deliveryDate),
    index('orders_customer_idx').on(t.customerId),
    check(
      'orders_payment_method_check',
      sql`${t.paymentMethod} in ('yape', 'plin', 'rappi', 'cash', 'transfer')`,
    ),
    check('orders_payment_status_check', sql`${t.paymentStatus} in ('pending', 'paid')`),
    check(
      'orders_delivery_status_check',
      sql`${t.deliveryStatus} in ('pending', 'on_the_way', 'delivered')`,
    ),
    check('orders_total_check', sql`${t.total} >= 0`),
  ],
);

export const orderItems = pgTable(
  'order_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id').notNull().references(() => orders.id),
    productId: text('product_id').notNull().references(() => products.id),
    productName: text('product_name').notNull(),
    kind: text('kind').notNull(),
    qty: integer('qty').notNull(),
    listUnitPrice: integer('list_unit_price').notNull(),
    unitPrice: integer('unit_price').notNull(),
    sort: integer('sort').notNull().default(0),
  },
  (t) => [
    index('order_items_order_idx').on(t.orderId),
    check('order_items_kind_check', sql`${t.kind} in ('flavor', 'custom_roll', 'box')`),
    check('order_items_qty_check', sql`${t.qty} > 0`),
    check('order_items_prices_check', sql`${t.listUnitPrice} >= 0 and ${t.unitPrice} >= 0`),
  ],
);

export const orderItemOptions = pgTable(
  'order_item_options',
  {
    itemId: uuid('item_id').notNull().references(() => orderItems.id),
    kind: text('kind').notNull(),
    optionId: text('option_id').notNull(),
    name: text('name').notNull(),
    price: integer('price').notNull(),
  },
  (t) => [
    index('order_item_options_item_idx').on(t.itemId),
    check('order_item_options_kind_check', sql`${t.kind} in ('filling', 'cover', 'topping')`),
    check('order_item_options_price_check', sql`${t.price} >= 0`),
  ],
);

export const orderItemFlavors = pgTable(
  'order_item_flavors',
  {
    itemId: uuid('item_id').notNull().references(() => orderItems.id),
    productId: text('product_id').notNull().references(() => products.id),
    name: text('name').notNull(),
    qty: integer('qty').notNull(),
  },
  (t) => [
    index('order_item_flavors_item_idx').on(t.itemId),
    check('order_item_flavors_qty_check', sql`${t.qty} > 0`),
  ],
);

export const orderEvents = pgTable(
  'order_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    orderId: uuid('order_id').notNull().references(() => orders.id),
    actorId: text('actor_id').notNull().references(() => user.id),
    at: timestamp('at', { withTimezone: true }).defaultNow().notNull(),
    type: text('type').notNull(),
    before: jsonb('before'),
    after: jsonb('after').notNull(),
  },
  (t) => [
    index('order_events_order_idx').on(t.orderId),
    check(
      'order_events_type_check',
      sql`${t.type} in ('created', 'edited', 'payment', 'delivery', 'voided')`,
    ),
  ],
);
