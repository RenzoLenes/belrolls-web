// Círculo girando para donde no cabe un esqueleto (botones que envían, descargas).
export function Spinner({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  return <span className={`p-spinner p-spinner--${size}`} data-spinner role="presentation" />;
}
