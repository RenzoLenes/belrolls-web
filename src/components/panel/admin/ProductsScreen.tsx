import { Pencil, Plus } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { useStore } from 'zustand';
import { formatMoney, parseSolesInput } from '../../../domain/money';
import type { OptionKind, PanelCatalog, PanelOption, PanelProduct, ProductKind } from '../../../domain/types';
import { catalogApi } from '../api';
import {
  createCatalogStore,
  type CatalogApi,
  type OptionInput,
  type ProductInput,
} from '../stores/catalog-store';
import { toastStore } from '../stores/toast-store';
import { Button, Dialog, Field, Select, Switch } from '../ui';

export interface ProductsScreenProps {
  /** Catálogo con los ocultos (includeHidden), armado en el servidor. */
  initial: PanelCatalog;
  api?: CatalogApi;
}

const KIND_LABEL: Record<ProductKind, string> = { flavor: 'Sabor', custom_roll: 'Rol armado', box: 'Caja' };
const KIND_OPTIONS = (Object.keys(KIND_LABEL) as ProductKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }));
const GROUPS: { kind: OptionKind; title: string; one: string }[] = [
  { kind: 'filling', title: 'Rellenos', one: 'Relleno' },
  { kind: 'cover', title: 'Coberturas', one: 'Cobertura' },
  { kind: 'topping', title: 'Toppings', one: 'Topping' },
];
const OPTION_KIND_OPTIONS = GROUPS.map((g) => ({ value: g.kind, label: g.one }));

// 1650 → '16.50', para que el campo arranque con el precio actual en soles.
function centsToText(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

function nameError(name: string): string | undefined {
  return name.trim() ? undefined : 'Escribe el nombre';
}

function ProductDialog({
  product,
  onClose,
  onSave,
}: {
  /** Sin producto: «Nuevo producto». */
  product: PanelProduct | null;
  onClose: () => void;
  onSave: (input: ProductInput) => Promise<boolean>;
}) {
  const formId = useId();
  const [name, setName] = useState(product?.name ?? '');
  const [kind, setKind] = useState<ProductKind>(product?.kind ?? 'flavor');
  const [price, setPrice] = useState(product ? centsToText(product.price) : '');
  const [boxSize, setBoxSize] = useState(product?.boxSize ? String(product.boxSize) : '');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);

  const parsedPrice = parseSolesInput(price);
  const size = /^\d+$/.test(boxSize.trim()) ? Number(boxSize.trim()) : NaN;
  const errors = {
    name: nameError(name),
    price: parsedPrice.ok ? undefined : parsedPrice.error,
    boxSize: kind === 'box' && !(Number.isInteger(size) && size >= 1) ? 'Escribe cuántos minis lleva la caja' : undefined,
  };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setTried(true);
    if (errors.name || errors.price || errors.boxSize || !parsedPrice.ok || saving) return;
    const input: ProductInput = {
      ...(product ? { id: product.id } : {}),
      name: name.trim(),
      kind,
      price: parsedPrice.cents,
      boxSize: kind === 'box' ? size : null,
    };
    if (product) {
      // Editar es optimista: la lista cambia ya y, si el servidor rechaza, vuelve con un aviso.
      void onSave(input);
      onClose();
      return;
    }
    setSaving(true);
    const ok = await onSave(input);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Dialog
      open
      title={product ? 'Editar producto' : 'Nuevo producto'}
      subtitle="El precio se escribe en soles, por ejemplo 21.50."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form={formId} loading={saving} loadingLabel="Creando producto">
            {product ? 'Guardar' : 'Crear producto'}
          </Button>
        </>
      }
    >
      <form id={formId} className="p-aform" onSubmit={submit} noValidate>
        <Field label="Nombre" value={name} error={tried ? errors.name : undefined} onChange={(e) => setName(e.currentTarget.value)} />
        <Select
          label="Tipo"
          value={kind}
          options={KIND_OPTIONS}
          onChange={(e) => setKind(e.currentTarget.value as ProductKind)}
        />
        {kind === 'box' && (
          <Field
            label="Tamaño de caja"
            hint="Cuántos minis lleva"
            inputMode="numeric"
            value={boxSize}
            error={tried ? errors.boxSize : undefined}
            onChange={(e) => setBoxSize(e.currentTarget.value)}
          />
        )}
        <Field
          label="Precio (S/)"
          inputMode="decimal"
          placeholder="21.50"
          value={price}
          error={tried ? errors.price : undefined}
          onChange={(e) => setPrice(e.currentTarget.value)}
        />
      </form>
    </Dialog>
  );
}

function OptionDialog({
  option,
  onClose,
  onSave,
}: {
  /** Sin opción: «Nueva opción». */
  option: PanelOption | null;
  onClose: () => void;
  onSave: (input: OptionInput) => Promise<boolean>;
}) {
  const formId = useId();
  const [kind, setKind] = useState<OptionKind>(option?.kind ?? 'filling');
  const [name, setName] = useState(option?.name ?? '');
  const [price, setPrice] = useState(option ? centsToText(option.price) : '0');
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const parsedPrice = parseSolesInput(price);
  const errors = { name: nameError(name), price: parsedPrice.ok ? undefined : parsedPrice.error };

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    setTried(true);
    if (errors.name || !parsedPrice.ok || saving) return;
    const input: OptionInput = { kind, ...(option ? { id: option.id } : {}), name: name.trim(), price: parsedPrice.cents };
    if (option) {
      void onSave(input);
      onClose();
      return;
    }
    setSaving(true);
    const ok = await onSave(input);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Dialog
      open
      title={option ? 'Editar opción' : 'Nueva opción'}
      subtitle="Opciones del rol armado. El precio extra se suma al precio base del rol."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form={formId} loading={saving} loadingLabel="Creando opción">
            {option ? 'Guardar' : 'Crear opción'}
          </Button>
        </>
      }
    >
      <form id={formId} className="p-aform" onSubmit={submit} noValidate>
        <Select
          label="Tipo"
          value={kind}
          options={OPTION_KIND_OPTIONS}
          // El tipo es parte del código de la opción: no se cambia al editar.
          disabled={option !== null}
          onChange={(e) => setKind(e.currentTarget.value as OptionKind)}
        />
        <Field label="Nombre" value={name} error={tried ? errors.name : undefined} onChange={(e) => setName(e.currentTarget.value)} />
        <Field
          label="Precio extra (S/)"
          inputMode="decimal"
          placeholder="2.50"
          value={price}
          error={tried ? errors.price : undefined}
          onChange={(e) => setPrice(e.currentTarget.value)}
        />
      </form>
    </Dialog>
  );
}

function EditButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <Button variant="ghost" aria-label={`Editar ${name}`} onClick={onClick}>
      <Pencil size={16} strokeWidth={2} aria-hidden="true" />
      Editar
    </Button>
  );
}

// /panel/productos: productos y opciones del rol armado, con precio y visible.
export function ProductsScreen({ initial, api = catalogApi }: ProductsScreenProps) {
  const [store] = useState(() =>
    createCatalogStore(api, initial, (text) => toastStore.getState().push({ kind: 'error', text })),
  );
  const products = useStore(store, (s) => s.products);
  const options = useStore(store, (s) => s.options);
  const [productDialog, setProductDialog] = useState<{ product: PanelProduct | null } | null>(null);
  const [optionDialog, setOptionDialog] = useState<{ option: PanelOption | null } | null>(null);

  return (
    <div className="p-admin">
      <div className="p-head">
        <div>
          <h1 className="p-title">Productos</h1>
          <p className="p-sub">Lo que está oculto no sale en el POS.</p>
        </div>
        <Button variant="primary" onClick={() => setProductDialog({ product: null })}>
          <Plus size={18} strokeWidth={2} aria-hidden="true" />
          Nuevo producto
        </Button>
      </div>

      <section className="p-card p-rcard">
        <h2 className="p-card-title">Sabores, roles y cajas</h2>
        {products.length === 0 ? (
          <p className="p-empty">Todavía no hay productos.</p>
        ) : (
          <table className="p-table p-table--editable">
            <thead>
              <tr>
                <th scope="col">Nombre</th>
                <th scope="col">Tipo</th>
                <th scope="col" className="p-num">
                  Caja
                </th>
                <th scope="col" className="p-num">
                  Precio
                </th>
                <th scope="col">Visible</th>
                <th scope="col">
                  <span className="p-sr">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className={p.visible ? undefined : 'is-off'}>
                  <td className="p-table__name">{p.name}</td>
                  <td data-label="Tipo">{KIND_LABEL[p.kind]}</td>
                  <td data-label="Caja" className="p-num">
                    {p.kind === 'box' && p.boxSize ? `${p.boxSize} minis` : '—'}
                  </td>
                  <td data-label="Precio" className="p-num">
                    {formatMoney(p.price)}
                  </td>
                  <td data-label="Visible">
                    <Switch
                      checked={p.visible}
                      label={`Visible: ${p.name}`}
                      onText="Visible"
                      offText="Oculto"
                      onChange={(v) => void store.getState().setProductVisible(p.id, v)}
                    />
                  </td>
                  <td className="p-table__acts">
                    <EditButton name={p.name} onClick={() => setProductDialog({ product: p })} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div className="p-head p-head--section">
        <h2 className="p-section-title">Opciones del rol armado</h2>
        <Button variant="secondary" onClick={() => setOptionDialog({ option: null })}>
          <Plus size={18} strokeWidth={2} aria-hidden="true" />
          Nueva opción
        </Button>
      </div>
      <div className="p-rgrid p-rgrid--flow">
        {GROUPS.map((g) => {
          const list = options.filter((o) => o.kind === g.kind);
          return (
            <section key={g.kind} className="p-card p-rcard">
              <h3 className="p-card-title">{g.title}</h3>
              {list.length === 0 ? (
                <p className="p-empty">Sin opciones.</p>
              ) : (
                <table className="p-table p-table--editable">
                  <thead>
                    <tr>
                      <th scope="col">Nombre</th>
                      <th scope="col" className="p-num">
                        Extra
                      </th>
                      <th scope="col">Visible</th>
                      <th scope="col">
                        <span className="p-sr">Acciones</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((o) => (
                      <tr key={o.id} className={o.visible ? undefined : 'is-off'}>
                        <td className="p-table__name">{o.name}</td>
                        <td data-label="Extra" className="p-num">
                          {o.price ? `+${formatMoney(o.price)}` : 'Sin extra'}
                        </td>
                        <td data-label="Visible">
                          <Switch
                            checked={o.visible}
                            label={`Visible: ${o.name}`}
                            onText="Visible"
                            offText="Oculto"
                            onChange={(v) => void store.getState().setOptionVisible(o.kind, o.id, v)}
                          />
                        </td>
                        <td className="p-table__acts">
                          <EditButton name={o.name} onClick={() => setOptionDialog({ option: o })} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          );
        })}
      </div>

      {productDialog && (
        <ProductDialog
          product={productDialog.product}
          onClose={() => setProductDialog(null)}
          onSave={(input) => store.getState().saveProduct(input)}
        />
      )}
      {optionDialog && (
        <OptionDialog
          option={optionDialog.option}
          onClose={() => setOptionDialog(null)}
          onSave={(input) => store.getState().saveOption(input)}
        />
      )}
    </div>
  );
}
