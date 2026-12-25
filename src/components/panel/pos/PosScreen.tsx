import { ArrowLeft, Check } from 'lucide-react';
import { useRef, useState } from 'react';
import { useStore } from 'zustand';
import { formatMoney } from '../../../domain/money';
import { isValidDni, normalizePhone } from '../../../domain/phone';
import type { PanelCatalog } from '../../../domain/types';
import type { CreateOrderInput, FoundCustomer } from '../../../server/orders/service';
import { posApi, type PosApi } from '../api';
import { createPosStore } from '../stores/pos-store';
import { toastStore } from '../stores/toast-store';
import { Button } from '../ui';
import { CartPanel } from './CartPanel';
import { CustomerStep, FIELD_IDS, type CustomerErrors } from './CustomerStep';
import { summaryText, todayInLima, tomorrowInLima } from './format';
import { PaymentStep } from './PaymentStep';
import { ProductsStep } from './ProductsStep';

export interface PosScreenProps {
  catalog: PanelCatalog;
  /** productId → URL de la foto. */
  images: Record<string, string>;
  /**
   * R4: con orderId se guarda con orders.edit en vez de crear (Task 13, «Editar»).
   * `stored`: DNI y nota guardados del cliente del pedido; se muestran mientras el teléfono
   * sea el del pedido y no se toquen, pero no se mandan (R8).
   */
  initial?: { orderId: string; input: CreateOrderInput; stored?: StoredCustomer };
  api?: PosApi;
  /** Después de guardar una edición (Task 13 decide a dónde volver). */
  onSaved?: (result: { number: number }) => void;
}

type StoredCustomer = { dni: string | null; note: string | null };

const STEPS = [
  { n: 1 as const, label: 'Productos', sub: 'Toca los productos para agregarlos.' },
  { n: 2 as const, label: 'Cliente', sub: 'Escribe el teléfono: si ya compró, sus datos se completan solos.' },
  { n: 3 as const, label: 'Pago', sub: 'Elige cómo paga y revisa el pedido.' },
];

type Store = ReturnType<typeof createPosStore>;

// Un pedido nuevo sale para mañana (hora de Lima) y guarda la dirección como habitual.
function applyDefaults(store: Store) {
  store.getState().setDeliveryDate(tomorrowInLima());
  store.getState().setSaveAddress(true);
}

// Sin Clipboard API (http sin TLS, navegadores viejos): textarea oculto y execCommand.
function legacyCopy(text: string): boolean {
  const area = document.createElement('textarea');
  area.value = text;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.opacity = '0';
  document.body.appendChild(area);
  try {
    area.select();
    return typeof document.execCommand === 'function' && document.execCommand('copy');
  } catch {
    return false;
  } finally {
    area.remove();
  }
}

export function copySummary(text: string) {
  const ok = () => toastStore.getState().push({ kind: 'ok', text: 'Resumen copiado' });
  const fail = () => toastStore.getState().push({ kind: 'error', text: 'No se pudo copiar el resumen' });
  const fallback = () => (legacyCopy(text) ? ok() : fail());
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(ok, fallback);
  } else {
    fallback();
  }
}

export function PosScreen({ catalog, images, initial, api = posApi, onSaved }: PosScreenProps) {
  const [store] = useState(() => {
    const s = createPosStore(catalog, initial);
    if (!initial) applyDefaults(s);
    return s;
  });
  const s = useStore(store);
  const editing = s.orderId !== null;

  const [errors, setErrors] = useState<CustomerErrors>({});
  // Resultado de la última búsqueda por teléfono (teléfono normalizado → cliente o null).
  const [lookup, setLookup] = useState<{ phone: string; customer: FoundCustomer | null } | null>(null);
  const [looking, setLooking] = useState(false);
  const pending = useRef<string | null>(null);
  // Al editar, el teléfono del pedido no se busca: completaría la dirección habitual
  // del cliente encima de la dirección de este pedido.
  const initialPhone = useRef(initial ? normalizePhone(initial.input.customer.phone) : null);

  const found = lookup?.customer ?? null;
  // Qué DNI y nota guardados se muestran: los del cliente encontrado o, al editar con el
  // teléfono del pedido, los de su propio cliente. Lo no tocado sigue en undefined (R8).
  const stored: StoredCustomer | null =
    found ??
    (initial?.stored && normalizePhone(s.customer.phone) === initialPhone.current ? initial.stored : null);
  const total = s.total();
  const count = s.count();
  const today = todayInLima();

  const clearError = (k: keyof CustomerErrors) => setErrors((e) => (e[k] ? { ...e, [k]: undefined } : e));

  const onPhone = (v: string) => {
    s.setCustomer({ phone: v });
    clearError('phone');
    // Otro teléfono: el aviso del cliente anterior ya no aplica.
    if (lookup && normalizePhone(v) !== lookup.phone) {
      if (lookup.customer) forgetCustomer(lookup.customer);
      setLookup(null);
    }
  };

  // Borra lo que se completó solo con el cliente anterior, si nadie lo cambió.
  // DNI y nota sin tocar ya están en undefined (R8: solo se muestran); lo escrito se queda.
  const forgetCustomer = (c: FoundCustomer) => {
    const st = store.getState();
    if (st.customer.name === c.name) st.setCustomer({ name: '' });
    if (st.deliveryAddress === c.address) st.setDeliveryAddress('');
  };

  const onPhoneBlur = async () => {
    const raw = store.getState().customer.phone;
    const phone = normalizePhone(raw);
    if (!phone) {
      if (raw.trim()) setErrors((e) => ({ ...e, phone: 'El teléfono debe tener 9 dígitos' }));
      return;
    }
    if (lookup?.phone === phone || pending.current === phone || phone === initialPhone.current) return;
    pending.current = phone;
    setLooking(true);
    try {
      const customer = await api.findByPhone(raw);
      // Si mientras tanto cambió el teléfono, esta respuesta ya no sirve.
      if (normalizePhone(store.getState().customer.phone) !== phone) return;
      setLookup({ phone, customer });
      if (customer) {
        const st = store.getState();
        // DNI y nota: lo que el usuario escribió se respeta; lo no tocado sigue en undefined
        // y el campo muestra lo guardado del cliente (R8).
        st.setCustomer({ name: customer.name });
        st.setDeliveryAddress(customer.address);
        setErrors((e) => ({ ...e, name: undefined, address: undefined }));
      }
    } catch {
      toastStore.getState().push({ kind: 'error', text: 'No se pudo buscar al cliente. Llena sus datos a mano.' });
    } finally {
      if (pending.current === phone) pending.current = null;
      setLooking(false);
    }
  };

  const validateCustomer = (): CustomerErrors => {
    const st = store.getState();
    const e: CustomerErrors = {};
    if (!normalizePhone(st.customer.phone)) e.phone = 'El teléfono debe tener 9 dígitos';
    if (!st.customer.name.trim()) e.name = 'Escribe el nombre del cliente';
    const dni = st.customer.dni;
    if (dni && !isValidDni(dni)) e.dni = 'El DNI debe tener 8 dígitos';
    if (!st.deliveryAddress.trim()) e.address = 'Escribe la dirección de entrega';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(st.deliveryDate)) e.date = 'Elige la fecha de entrega';
    else if (!editing && st.deliveryDate < today) e.date = 'La fecha ya pasó: elige hoy o un día siguiente';
    return e;
  };

  const top = useRef<HTMLDivElement>(null);
  // Desde el primer cambio de paso, cada paso entra con un fundido suave.
  const stepMoved = useRef(false);
  const goTo = (n: 1 | 2 | 3) => {
    stepMoved.current = true;
    s.setStep(n);
    // Cada paso empieza arriba (en el celular el anterior pudo quedar muy abajo).
    top.current?.scrollIntoView?.({ block: 'start' });
  };

  const next = () => {
    if (s.step === 1) return goTo(2);
    const e = validateCustomer();
    const first = (Object.keys(e) as (keyof CustomerErrors)[]).find((k) => e[k]);
    setErrors(e);
    if (first) {
      document.getElementById(FIELD_IDS[first])?.focus();
      return;
    }
    goTo(3);
  };

  const submit = async () => {
    const st = store.getState();
    if (st.submitting || st.lines.length === 0) return;
    st.setSubmitting(true);
    const input = st.toInput();
    // El resumen se arma antes de limpiar el carrito.
    const snapshot = {
      lines: st.lines.map((l) => ({ ...l, charged: l.unitPrice ?? l.listUnitPrice })),
      total: st.total(),
      deliveryDate: input.deliveryDate,
      deliveryAddress: input.deliveryAddress,
    };
    try {
      let number: number;
      if (st.orderId) {
        const { paymentStatus: _omit, ...editInput } = input;
        ({ number } = await api.edit(st.orderId, editInput));
      } else {
        ({ number } = await api.create(input));
      }
      const text = summaryText({ number, ...snapshot }, catalog);
      toastStore.getState().push({
        kind: 'ok',
        text: `Pedido #${number} ${st.orderId ? 'actualizado' : 'registrado'}`,
        action: { label: 'Copiar resumen', run: () => copySummary(text) },
      });
      if (st.orderId) {
        store.getState().setSubmitting(false);
        onSaved?.({ number });
        return;
      }
      store.getState().reset();
      applyDefaults(store);
      setLookup(null);
      setErrors({});
      goTo(1);
    } catch (err) {
      store.getState().setSubmitting(false);
      const text = err instanceof Error && err.message ? err.message : 'No se pudo registrar el pedido, intenta de nuevo';
      toastStore.getState().push({ kind: 'error', text });
    }
  };

  const step = STEPS[s.step - 1];
  const cartAction =
    s.step === 3
      ? undefined
      : s.lines.length === 0
        ? { label: 'Continuar', onClick: next, disabled: true }
        : { label: `Continuar · ${formatMoney(total)}`, onClick: next };

  return (
    <div className="p-pos-screen" ref={top}>
      <div className="p-head">
        <div>
          <h1 className="p-title">{editing ? 'Editar pedido' : 'Nuevo pedido'}</h1>
          <p className="p-sub">{step.sub}</p>
        </div>
        <ol className="p-steps" aria-label="Pasos">
          {STEPS.map((st, i) => {
            const state = st.n === s.step ? 'on' : st.n < s.step ? 'done' : 'todo';
            return (
              <li key={st.n} className={`p-steps__item is-${state}`} aria-current={state === 'on' ? 'step' : undefined}>
                {i > 0 && <span className="p-steps__bar" aria-hidden="true" />}
                <button
                  type="button"
                  className="p-steps__btn"
                  disabled={state !== 'done'}
                  onClick={() => goTo(st.n)}
                  aria-label={`Paso ${st.n}: ${st.label}`}
                >
                  <span className="p-steps__n">
                    {state === 'done' ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : st.n}
                  </span>
                  <span className="p-steps__lbl">{st.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div className="p-pos">
        <div key={s.step} className={stepMoved.current ? 'p-pos__main p-fade-in' : 'p-pos__main'}>
          {s.step > 1 && (
            <Button variant="ghost" className="p-back" onClick={() => goTo((s.step - 1) as 1 | 2)}>
              <ArrowLeft size={18} strokeWidth={2} aria-hidden="true" />
              Volver a {STEPS[s.step - 2].label.toLowerCase()}
            </Button>
          )}
          {s.step === 1 && (
            <ProductsStep
              catalog={catalog}
              images={images}
              lines={s.lines}
              onAddFlavor={s.addFlavor}
              onAddCustomRoll={s.addCustomRoll}
              onAddBox={s.addBox}
            />
          )}
          {s.step === 2 && (
            <CustomerStep
              customer={s.customer}
              deliveryAddress={s.deliveryAddress}
              saveAddress={s.saveAddress}
              deliveryDate={s.deliveryDate}
              comment={s.comment}
              minDate={editing ? undefined : today}
              found={found}
              stored={stored}
              lookedUp={lookup ? lookup.customer !== null : null}
              looking={looking}
              errors={errors}
              onPhone={onPhone}
              onPhoneBlur={onPhoneBlur}
              onCustomer={(patch) => {
                s.setCustomer(patch);
                if ('name' in patch) clearError('name');
                if ('dni' in patch) clearError('dni');
              }}
              onAddress={(v) => {
                s.setDeliveryAddress(v);
                clearError('address');
              }}
              onSaveAddress={s.setSaveAddress}
              onDate={(v) => {
                s.setDeliveryDate(v);
                clearError('date');
              }}
              onComment={s.setComment}
            />
          )}
          {s.step === 3 && (
            <PaymentStep
              catalog={catalog}
              lines={s.lines}
              total={total}
              customer={s.customer}
              deliveryDate={s.deliveryDate}
              deliveryAddress={s.deliveryAddress}
              comment={s.comment}
              paymentMethod={s.paymentMethod}
              paymentStatus={s.paymentStatus}
              editing={editing}
              submitting={s.submitting}
              disabled={s.lines.length === 0}
              onMethod={s.setPaymentMethod}
              onStatus={s.setPaymentStatus}
              onSubmit={submit}
            />
          )}
        </div>
        <CartPanel
          catalog={catalog}
          lines={s.lines}
          total={total}
          count={count}
          onQty={s.setQty}
          onPrice={s.setUnitPrice}
          action={cartAction}
          hideOnMobile={s.step === 3}
        />
      </div>
    </div>
  );
}
