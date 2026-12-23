import { eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { customers } from '../db/schema';

export type Customer = typeof customers.$inferSelect;

export interface CustomerInput {
  phone: string;
  name: string;
  // undefined = conservar lo guardado (Drizzle omite los undefined en set); null = borrar.
  dni?: string | null;
  note?: string | null;
  address: string;
  createdBy: string;
}

export async function findCustomerByPhone(db: Db, phone: string): Promise<Customer | null> {
  const [row] = await db.select().from(customers).where(eq(customers.phone, phone)).limit(1);
  return row ?? null;
}

// Un solo cliente por teléfono. Con `saveAddress: false` la dirección de un cliente
// que ya existe no cambia (la dirección del pedido puede ser otra, de una sola vez).
export async function upsertCustomer(
  db: Db,
  data: CustomerInput,
  opts: { saveAddress: boolean },
): Promise<Customer> {
  const existing = await findCustomerByPhone(db, data.phone);
  if (!existing) {
    const [row] = await db.insert(customers).values(data).returning();
    return row!;
  }
  const [row] = await db
    .update(customers)
    .set({
      name: data.name,
      dni: data.dni,
      note: data.note,
      ...(opts.saveAddress ? { address: data.address } : {}),
    })
    .where(eq(customers.id, existing.id))
    .returning();
  return row!;
}
