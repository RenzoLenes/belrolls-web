import { formatMoney } from '../../../domain/money';

interface ProductTileProps {
  name: string;
  /** En céntimos. */
  price: number;
  image?: string;
  /** Sin foto: lo que va en el recuadro (por defecto, la inicial del nombre). */
  placeholder?: string;
  exclusive?: boolean;
  count?: number;
  onAdd: () => void;
}

export function ProductTile({ name, price, image, placeholder, exclusive, count = 0, onAdd }: ProductTileProps) {
  return (
    <button type="button" className="p-tile" onClick={onAdd}>
      {image ? (
        <img src={image} alt="" className="p-tile__img" />
      ) : (
        <span className="p-tile__img p-tile__initial" aria-hidden="true">
          {placeholder ?? name.trim().charAt(0).toUpperCase()}
        </span>
      )}
      {exclusive && <span className="p-tile__tag">Exclusivo</span>}
      <strong>{name}</strong>
      <span className="p-tile__price">{formatMoney(price)}</span>
      {count > 0 && (
        <span className="p-tile__count" aria-label={`${count} en el pedido`}>
          {count}
        </span>
      )}
    </button>
  );
}
