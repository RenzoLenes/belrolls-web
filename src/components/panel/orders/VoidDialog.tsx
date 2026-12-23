import { useEffect, useId, useState } from 'react';
import { Button, Dialog, Field } from '../ui';

interface VoidDialogProps {
  open: boolean;
  number: number;
  onClose: () => void;
  /** Recibe el motivo ya sin espacios sobrantes. */
  onConfirm: (reason: string) => void;
}

const MIN_LETTERS = 3;
const REASON_ERROR = 'Escribe el motivo, con al menos 3 letras';

// Anular no borra nada: el pedido queda con su motivo, quién y cuándo.
export function VoidDialog({ open, number, onClose, onConfirm }: VoidDialogProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | undefined>();
  const formId = useId();

  // Cada vez que se abre empieza vacía.
  useEffect(() => {
    if (open) {
      setReason('');
      setError(undefined);
    }
  }, [open]);

  const submit = () => {
    // Al menos 3 caracteres que no sean espacios («a b» no cuenta).
    if (reason.replace(/\s/g, '').length < MIN_LETTERS) {
      setError(REASON_ERROR);
      return;
    }
    onConfirm(reason.trim());
  };

  return (
    <Dialog
      open={open}
      title={`Anular el pedido #${number}`}
      subtitle="El pedido queda anulado y deja de sumar en los reportes. No se borra: queda el motivo, quién y cuándo."
      onClose={onClose}
      footer={
        <Button variant="danger" type="submit" form={formId} className="p-block">
          Anular pedido
        </Button>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Field
          label="Motivo"
          value={reason}
          error={error}
          hint={error ? undefined : 'Por ejemplo: el cliente canceló, pedido duplicado.'}
          maxLength={300}
          onChange={(e) => {
            setReason(e.currentTarget.value);
            if (error) setError(undefined);
          }}
        />
      </form>
    </Dialog>
  );
}
