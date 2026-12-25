interface SkeletonProps {
  variant: 'tile' | 'row' | 'stat' | 'detail';
  count?: number;
}

// Esqueleto con la forma de lo que va a aparecer.
function Item({ variant }: { variant: SkeletonProps['variant'] }) {
  switch (variant) {
    case 'tile':
      return (
        <div className="p-sk-tile" data-skeleton-item>
          <div className="p-sk p-sk--img" />
          <div className="p-sk p-sk--l1" />
          <div className="p-sk p-sk--l2" />
        </div>
      );
    case 'row':
      return (
        <div className="p-sk-row" data-skeleton-item>
          <div className="p-sk" />
          <div className="p-sk" />
          <div className="p-sk" />
          <div className="p-sk" />
          <div className="p-sk" />
        </div>
      );
    case 'stat':
      return (
        <div className="p-sk-stat" data-skeleton-item>
          <div className="p-sk p-sk--l2" />
          <div className="p-sk p-sk--big" />
        </div>
      );
    case 'detail':
      return (
        <div className="p-sk-detail" data-skeleton-item>
          <div className="p-sk p-sk--big" />
          <div className="p-sk p-sk--l1" />
          <div className="p-sk p-sk--l1" />
          <div className="p-sk p-sk--block" />
        </div>
      );
  }
}

export function Skeleton({ variant, count = 1 }: SkeletonProps) {
  return (
    <div className={`p-skeleton p-skeleton--${variant}`} data-skeleton aria-busy="true" aria-label="Actualizando" role="group">
      {Array.from({ length: count }, (_, i) => (
        <Item key={i} variant={variant} />
      ))}
    </div>
  );
}
