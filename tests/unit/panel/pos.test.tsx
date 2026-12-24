// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { catalog as site } from '../../../src/data/catalog';
import type { PanelCatalog, PanelOption, PanelProduct } from '../../../src/domain/types';
import type { CreateOrderInput } from '../../../src/server/orders/service';

// La pantalla habla con el servidor por api.ts (Astro Actions); aquí se reemplaza.
const api = vi.hoisted(() => ({
  create: vi.fn(),
  edit: vi.fn(),
  findByPhone: vi.fn(),
}));
vi.mock('../../../src/components/panel/api', () => ({ posApi: api, ordersApi: {} }));
const signIn = vi.hoisted(() => vi.fn());
vi.mock('../../../src/lib/auth-client', () => ({ authClient: { signIn: { email: signIn } } }));

import { BoxDialog } from '../../../src/components/panel/pos/BoxDialog';
import { CustomRollDialog } from '../../../src/components/panel/pos/CustomRollDialog';
import { copySummary, PosScreen } from '../../../src/components/panel/pos/PosScreen';
import { LoginForm } from '../../../src/components/panel/LoginForm';
import { toastStore } from '../../../src/components/panel/stores/toast-store';

// El mismo catálogo que siembra panel:seed, armado desde el de la web.
function panelCatalog(): PanelCatalog {
  const products: PanelProduct[] = site.flavors.map((f, i) => ({
    id: f.id, name: f.name, kind: 'flavor', price: f.price, boxSize: null, image: f.image, visible: true, sort: i,
  }));
  products.push(
    { id: 'rol-armado', name: 'Rol armado', kind: 'custom_roll', price: site.baseRollPrice, boxSize: null, image: null, visible: true, sort: 50 },
    { id: 'caja-24-mini', name: 'Caja de 24 mini roles', kind: 'box', price: 6500, boxSize: 24, image: null, visible: true, sort: 51 },
  );
  const options: PanelOption[] = [
    ...site.fillings.map((o, i) => ({ kind: 'filling' as const, id: o.id, name: o.name, price: o.price, visible: true, sort: i })),
    ...site.covers.map((o, i) => ({ kind: 'cover' as const, id: o.id, name: o.name, price: o.price, visible: true, sort: i })),
    ...site.toppings.map((o, i) => ({ kind: 'topping' as const, id: o.id, name: o.name, price: o.price, visible: true, sort: i })),
  ];
  return { products, options, maxToppings: site.maxToppings };
}

const cat = panelCatalog();
const product = (id: string) => cat.products.find((p) => p.id === id)!;
const flush = () => act(() => new Promise((r) => setTimeout(r, 0)));

beforeEach(() => {
  api.create.mockReset();
  api.edit.mockReset();
  api.findByPhone.mockReset();
  signIn.mockReset();
});
afterEach(() => {
  cleanup();
  for (const t of toastStore.getState().toasts) toastStore.getState().dismiss(t.id);
});

describe('CustomRollDialog', () => {
  it('relleno Nutella y cobertura Nutella → S/ 21.00; un 2.º topping reemplaza al primero', () => {
    const onAdd = vi.fn();
    render(<CustomRollDialog open product={product('rol-armado')} catalog={cat} onClose={() => {}} onAdd={onAdd} />);
    const group = (name: string) => within(screen.getByRole('group', { name }));

    fireEvent.click(group('Relleno').getByRole('button', { name: /Nutella/ }));
    fireEvent.click(group('Cobertura').getByRole('button', { name: /Nutella/ }));
    expect(screen.getByText('S/ 21.00')).toBeTruthy();

    const fresas = group('Topping').getByRole('button', { name: 'Fresas' });
    const pecanas = group('Topping').getByRole('button', { name: 'Pecanas' });
    fireEvent.click(fresas);
    expect(fresas).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(pecanas);
    expect(pecanas).toHaveAttribute('aria-pressed', 'true');
    expect(fresas).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Agregar al pedido' }));
    expect(onAdd).toHaveBeenCalledWith({
      productId: 'rol-armado',
      fillingId: 'nutella',
      coverId: 'nutella',
      toppingIds: ['pecanas'],
    });
  });

  it('sin cobertura no deja agregar', () => {
    render(<CustomRollDialog open product={product('rol-armado')} catalog={cat} onClose={() => {}} onAdd={() => {}} />);
    expect(screen.getByRole('button', { name: 'Agregar al pedido' })).toBeDisabled();
  });
});

describe('BoxDialog', () => {
  it('caja de 24: con 16 «Agregar» está deshabilitado y dice «16 de 24»; con 24 se habilita', () => {
    const onAdd = vi.fn();
    render(<BoxDialog open box={product('caja-24-mini')} catalog={cat} images={{}} onClose={() => {}} onAdd={onAdd} />);
    const plus = (name: string) => screen.getByRole('button', { name: `Sumar ${name}` });

    for (let i = 0; i < 16; i++) fireEvent.click(plus('Clásico'));
    expect(screen.getByText('16 de 24')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Agregar' })).toBeDisabled();

    for (let i = 0; i < 8; i++) fireEvent.click(plus('Nutella'));
    expect(screen.getByText('24 de 24')).toBeTruthy();
    expect(plus('Pistacho')).toBeDisabled();
    const add = screen.getByRole('button', { name: 'Agregar' });
    expect(add).toBeEnabled();
    fireEvent.click(add);
    // En el orden del catálogo.
    expect(onAdd).toHaveBeenCalledWith([
      { productId: 'clasico', qty: 16 },
      { productId: 'nutella', qty: 8 },
    ]);
  });

  it('escribir una cantidad mayor a lo que falta se recorta', () => {
    render(<BoxDialog open box={product('caja-24-mini')} catalog={cat} images={{}} onClose={() => {}} onAdd={() => {}} />);
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Cantidad de Clásico' }), { target: { value: '30' } });
    expect(screen.getByText('24 de 24')).toBeTruthy();
  });
});

describe('PosScreen', () => {
  const tile = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });

  it('tocar «Clásico» dos veces → el carrito muestra 2 y «Continuar · S/ 32.00»', () => {
    render(<PosScreen catalog={cat} images={{}} />);
    fireEvent.click(tile('Clásico'));
    fireEvent.click(tile('Clásico'));
    const cart = screen.getByRole('region', { name: 'Pedido' });
    expect(within(cart).getByText('2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continuar · S/ 32.00' })).toBeEnabled();
  });

  it('el primer paso aparece sin fundido; al pasar al paso 2 entra con fundido', () => {
    const { container } = render(<PosScreen catalog={cat} images={{}} />);
    expect(container.querySelector('.p-pos__main.p-fade-in')).toBeNull();
    fireEvent.click(tile('Clásico'));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar · S/ 16.00' }));
    expect(container.querySelector('.p-pos__main.p-fade-in')).not.toBeNull();
  });

  it('flujo completo: cliente encontrado, efectivo, registra y limpia', async () => {
    api.findByPhone.mockResolvedValue({
      name: 'Camila Villavicencio', phone: '+51933632662', dni: '45123789', address: 'Av. San Borja Sur 812', note: null, orderCount: 4,
    });
    let resolve!: (v: { id: string; number: number; total: number }) => void;
    api.create.mockReturnValue(new Promise((r) => (resolve = r)));
    render(<PosScreen catalog={cat} images={{}} />);

    fireEvent.click(tile('Clásico'));
    fireEvent.click(screen.getByRole('button', { name: 'Continuar · S/ 16.00' }));

    const phone = screen.getByLabelText('Teléfono');
    fireEvent.change(phone, { target: { value: '933 632 662' } });
    fireEvent.blur(phone);
    // Mientras espera hay spinner, nunca texto.
    expect(document.querySelector('.p-phone [data-spinner]')).not.toBeNull();
    await flush();
    expect(api.findByPhone).toHaveBeenCalledWith('933 632 662');
    expect(screen.getByText('✓ Camila Villavicencio · 4 pedidos antes')).toBeTruthy();
    expect(screen.getByLabelText('Nombre')).toHaveValue('Camila Villavicencio');
    expect(screen.getByLabelText('Dirección de entrega')).toHaveValue('Av. San Borja Sur 812');
    expect(screen.getByLabelText('Usar también como dirección habitual')).toBeChecked();
    // Mañana en Lima, en formato de fecha.
    expect((screen.getByLabelText('Fecha de entrega') as HTMLInputElement).value).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    fireEvent.click(screen.getByRole('button', { name: 'Continuar · S/ 16.00' }));
    fireEvent.click(within(screen.getByRole('group', { name: 'Método de pago' })).getByRole('button', { name: 'Efectivo' }));
    fireEvent.click(within(screen.getByRole('group', { name: '¿Ya pagó?' })).getByRole('button', { name: 'Sí, ya pagó' }));
    fireEvent.click(screen.getByRole('button', { name: 'Registrar pedido' }));

    const busy = screen.getByRole('button', { name: 'Registrando' });
    expect(busy).toBeDisabled();
    expect(busy.querySelector('[data-spinner]')).not.toBeNull();

    const sent = api.create.mock.calls[0][0] as CreateOrderInput;
    expect(sent).toMatchObject({
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      saveAddress: true,
      deliveryAddress: 'Av. San Borja Sur 812',
      lines: [{ kind: 'flavor', productId: 'clasico', qty: 1 }],
      customer: { phone: '933 632 662', name: 'Camila Villavicencio' },
    });
    // R8: DNI y nota sin tocar no se mandan (el servidor conserva lo guardado).
    expect(sent.customer).not.toHaveProperty('dni');
    expect(sent.customer).not.toHaveProperty('note');

    await act(async () => resolve({ id: 'o1', number: 154, total: 1600 }));
    const [toast] = toastStore.getState().toasts;
    expect(toast).toMatchObject({ kind: 'ok', text: 'Pedido #154 registrado', action: { label: 'Copiar resumen' } });

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true, writable: true });
    toast.action!.run();
    const text = writeText.mock.calls[0][0] as string;
    expect(text).toContain('1 × Clásico');
    expect(text).toContain('Total: S/ 16.00');
    expect(text).toContain('Av. San Borja Sur 812');

    // Vuelve al paso 1 con el carrito vacío.
    expect(screen.getByRole('tab', { name: 'Sabores' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Continuar/ })).toBeDisabled();
  });

  it('borrar el DNI a propósito manda una cadena vacía', async () => {
    api.findByPhone.mockResolvedValue(null);
    api.create.mockResolvedValue({ id: 'o2', number: 155, total: 1600 });
    render(<PosScreen catalog={cat} images={{}} />);
    fireEvent.click(tile('Clásico'));
    fireEvent.click(screen.getByRole('button', { name: /^Continuar/ }));
    fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: '911222333' } });
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Rosa' } });
    fireEvent.change(screen.getByLabelText('DNI (opcional)'), { target: { value: '1234' } });
    fireEvent.change(screen.getByLabelText('DNI (opcional)'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Dirección de entrega'), { target: { value: 'Calle 1' } });
    fireEvent.click(screen.getByRole('button', { name: /^Continuar/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    await flush();
    expect((api.create.mock.calls[0][0] as CreateOrderInput).customer.dni).toBe('');
  });

  it('corregir el teléfono no borra el DNI ni la nota que se escribieron', async () => {
    api.findByPhone.mockImplementation(async (phone: string) =>
      phone.replace(/\D/g, '') === '933632662'
        ? { name: 'Camila', phone: '+51933632662', dni: '45123789', address: 'Av. Lima 1', note: 'Guardada', orderCount: 2 }
        : null,
    );
    render(<PosScreen catalog={cat} images={{}} />);
    fireEvent.click(tile('Clásico'));
    fireEvent.click(screen.getByRole('button', { name: /^Continuar/ }));
    const phone = screen.getByLabelText('Teléfono');
    const dni = screen.getByLabelText('DNI (opcional)');
    const note = screen.getByLabelText('Nota del cliente (opcional)');

    fireEvent.change(phone, { target: { value: '911222333' } });
    fireEvent.blur(phone);
    await flush();
    fireEvent.change(dni, { target: { value: '12345678' } });
    fireEvent.change(note, { target: { value: 'Sin pasas' } });

    // El teléfono correcto es de un cliente conocido: lo escrito se respeta.
    fireEvent.change(phone, { target: { value: '933632662' } });
    fireEvent.blur(phone);
    await flush();
    expect(screen.getByText('✓ Camila · 2 pedidos antes')).toBeTruthy();
    expect(screen.getByLabelText('Nombre')).toHaveValue('Camila');
    expect(dni).toHaveValue('12345678');
    expect(note).toHaveValue('Sin pasas');

    // Otro cambio: se borra el nombre completado solo; DNI y nota escritos se quedan.
    fireEvent.change(phone, { target: { value: '944555666' } });
    expect(screen.getByLabelText('Nombre')).toHaveValue('');
    expect(dni).toHaveValue('12345678');
    expect(note).toHaveValue('Sin pasas');
  });

  it('sin tocar DNI ni nota, cambiar de cliente deja de mostrarlos y no los manda (R8)', async () => {
    api.findByPhone.mockResolvedValue({
      name: 'Camila', phone: '+51933632662', dni: '45123789', address: 'Av. Lima 1', note: 'Guardada', orderCount: 2,
    });
    render(<PosScreen catalog={cat} images={{}} />);
    fireEvent.click(tile('Clásico'));
    fireEvent.click(screen.getByRole('button', { name: /^Continuar/ }));
    const phone = screen.getByLabelText('Teléfono');
    fireEvent.change(phone, { target: { value: '933632662' } });
    fireEvent.blur(phone);
    await flush();
    expect(screen.getByLabelText('DNI (opcional)')).toHaveValue('45123789');
    fireEvent.change(phone, { target: { value: '944555666' } });
    expect(screen.getByLabelText('DNI (opcional)')).toHaveValue('');
    expect(screen.getByLabelText('Nota del cliente (opcional)')).toHaveValue('');
  });

  it('sin nombre ni dirección no avanza y explica qué falta', () => {
    render(<PosScreen catalog={cat} images={{}} />);
    fireEvent.click(tile('Clásico'));
    fireEvent.click(screen.getByRole('button', { name: /^Continuar/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Continuar/ }));
    expect(screen.getByText('El teléfono debe tener 9 dígitos')).toBeTruthy();
    expect(screen.getByText('Escribe el nombre del cliente')).toBeTruthy();
    expect(screen.getByText('Escribe la dirección de entrega')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Registrar pedido' })).toBeNull();
  });

  it('si el servidor rechaza, avisa y se queda en el paso de pago', async () => {
    api.findByPhone.mockResolvedValue(null);
    api.create.mockRejectedValue(new Error('El producto ya no está a la venta'));
    render(<PosScreen catalog={cat} images={{}} />);
    fireEvent.click(tile('Clásico'));
    fireEvent.click(screen.getByRole('button', { name: /^Continuar/ }));
    fireEvent.change(screen.getByLabelText('Teléfono'), { target: { value: '911222333' } });
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Rosa' } });
    fireEvent.change(screen.getByLabelText('Dirección de entrega'), { target: { value: 'Calle 1' } });
    fireEvent.click(screen.getByRole('button', { name: /^Continuar/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Registrar pedido' }));
    await flush();
    expect(toastStore.getState().toasts[0]).toMatchObject({ kind: 'error', text: 'El producto ya no está a la venta' });
    expect(screen.getByRole('button', { name: 'Registrar pedido' })).toBeEnabled();
  });

  it('R4: con orderId guarda con edit y avisa «Pedido #N actualizado»', async () => {
    api.edit.mockResolvedValue({ number: 77 });
    const input: CreateOrderInput = {
      customer: { phone: '+51933632662', name: 'Ana', dni: null, note: null },
      saveAddress: false,
      deliveryDate: '2026-12-24',
      deliveryAddress: 'Av. Lima 1',
      comment: null,
      paymentMethod: 'plin',
      paymentStatus: 'paid',
      lines: [{ kind: 'flavor', productId: 'clasico', qty: 2, unitPrice: 1500 }],
    };
    render(<PosScreen catalog={cat} images={{}} initial={{ orderId: '6b1f7a3e-0000-4000-8000-000000000001', input }} />);
    expect(screen.getByRole('heading', { name: 'Editar pedido' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar · S/ 30.00' }));
    // El teléfono del pedido no se vuelve a buscar (no pisa la dirección de este pedido).
    fireEvent.blur(screen.getByLabelText('Teléfono'));
    expect(api.findByPhone).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Dirección de entrega')).toHaveValue('Av. Lima 1');
    fireEvent.click(screen.getByRole('button', { name: 'Continuar · S/ 30.00' }));
    // El pago se cambia desde el pedido, no al editar.
    expect(screen.queryByRole('group', { name: '¿Ya pagó?' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await flush();
    expect(api.create).not.toHaveBeenCalled();
    const [orderId, sent] = api.edit.mock.calls[0];
    expect(orderId).toBe('6b1f7a3e-0000-4000-8000-000000000001');
    expect(sent).not.toHaveProperty('paymentStatus');
    expect(sent.lines[0]).toMatchObject({ unitPrice: 1500 });
    expect(toastStore.getState().toasts[0]).toMatchObject({ kind: 'ok', text: 'Pedido #77 actualizado' });
  });
});

describe('Copiar resumen', () => {
  const realExec = document.execCommand;
  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true, writable: true });
    document.execCommand = realExec;
  });
  const lastToast = () => toastStore.getState().toasts.at(-1);

  it('sin Clipboard API copia con un textarea oculto y execCommand', () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true, writable: true });
    let copied = '';
    document.execCommand = vi.fn(() => {
      copied = document.querySelector('textarea')?.value ?? '';
      return true;
    });
    copySummary('Pedido #9 · Belrolls');
    expect(document.execCommand).toHaveBeenCalledWith('copy');
    expect(copied).toBe('Pedido #9 · Belrolls');
    expect(document.querySelector('textarea')).toBeNull();
    expect(lastToast()).toMatchObject({ kind: 'ok', text: 'Resumen copiado' });
  });

  it('si execCommand también falla, avisa el error', () => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true, writable: true });
    document.execCommand = vi.fn(() => false);
    copySummary('x');
    expect(lastToast()).toMatchObject({ kind: 'error', text: 'No se pudo copiar el resumen' });
  });

  it('si la Clipboard API rechaza, prueba execCommand', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true, writable: true });
    document.execCommand = vi.fn(() => true);
    copySummary('x');
    await flush();
    expect(document.execCommand).toHaveBeenCalledWith('copy');
    expect(lastToast()).toMatchObject({ kind: 'ok', text: 'Resumen copiado' });
  });
});

describe('LoginForm', () => {
  const fill = () => {
    fireEvent.change(screen.getByLabelText('Correo'), { target: { value: 'ana@belrolls.pe' } });
    fireEvent.change(screen.getByLabelText('Contraseña'), { target: { value: 'secreta-larga' } });
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
  };

  it('credenciales malas → «Correo o contraseña incorrectos»', async () => {
    signIn.mockResolvedValue({ data: null, error: { status: 401, message: 'Invalid email or password' } });
    render(<LoginForm />);
    fill();
    await flush();
    expect(signIn).toHaveBeenCalledWith({ email: 'ana@belrolls.pe', password: 'secreta-larga' });
    expect(screen.getByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos');
  });

  it('429 → «Demasiados intentos, espera un minuto»', async () => {
    signIn.mockResolvedValue({ data: null, error: { status: 429, message: 'Too many requests' } });
    render(<LoginForm />);
    fill();
    await flush();
    expect(screen.getByRole('alert')).toHaveTextContent('Demasiados intentos, espera un minuto');
  });
});
