// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Button,
  Chip,
  Dialog,
  Field,
  ProductTile,
  Skeleton,
  Spinner,
  StatCard,
  StatusBadge,
  Tabs,
  Toast,
} from '../../../src/components/panel/ui';

afterEach(cleanup);

describe('Button', () => {
  it('con loading muestra el spinner y el texto, bloquea y marca aria-busy', () => {
    render(
      <Button variant="primary" loading loadingLabel="Registrando">
        Registrar pedido
      </Button>,
    );
    const b = screen.getByRole('button');
    expect(b).toBeDisabled();
    expect(b).toHaveTextContent('Registrando');
    expect(b).not.toHaveTextContent('Registrar pedido');
    expect(b).toHaveAttribute('aria-busy', 'true');
    expect(b.querySelector('[data-spinner]')).not.toBeNull();
  });

  it('sin loading dispara onClick', () => {
    const fn = vi.fn();
    render(<Button variant="secondary" onClick={fn}>Ir</Button>);
    fireEvent.click(screen.getByRole('button'));
    expect(fn).toHaveBeenCalledOnce();
  });
});

describe('Field', () => {
  it('enlaza etiqueta, ayuda y error con el input', () => {
    render(<Field label="Teléfono" hint="9 dígitos" error="Falta un dígito" />);
    const input = screen.getByLabelText('Teléfono');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    const ids = (input.getAttribute('aria-describedby') ?? '').split(' ');
    expect(ids.map((id) => document.getElementById(id)?.textContent)).toContain('Falta un dígito');
  });

  it('sin error no marca aria-invalid', () => {
    render(<Field label="Nombre" hint="Como en el pedido" />);
    expect(screen.getByLabelText('Nombre')).toHaveAttribute('aria-invalid', 'false');
  });
});

describe('Tabs', () => {
  it('es un tablist y cambia de pestaña', () => {
    const fn = vi.fn();
    render(<Tabs tabs={[{ id: 'a', label: 'Sabores' }, { id: 'b', label: 'Cajas' }]} value="a" onChange={fn} />);
    expect(screen.getByRole('tablist')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Sabores' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('tab', { name: 'Cajas' }));
    expect(fn).toHaveBeenCalledWith('b');
  });
});

describe('ProductTile', () => {
  it('muestra precio, exclusivo y contador', () => {
    const fn = vi.fn();
    render(<ProductTile name="Nutella" price={2100} exclusive count={2} onAdd={fn} />);
    expect(screen.getByText('S/ 21.00')).toBeTruthy();
    expect(screen.getByText('Exclusivo')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();
    fireEvent.click(screen.getByRole('button'));
    expect(fn).toHaveBeenCalledOnce();
  });

  it('sin imagen muestra la inicial', () => {
    render(<ProductTile name="Nutella" price={2100} onAdd={() => {}} />);
    expect(screen.getByText('N')).toBeTruthy();
  });
});

describe('Chip', () => {
  it('usa aria-pressed y muestra el precio extra', () => {
    const fn = vi.fn();
    render(<Chip selected extraPrice={250} onToggle={fn}>Fresa</Chip>);
    const c = screen.getByRole('button');
    expect(c).toHaveAttribute('aria-pressed', 'true');
    expect(c).toHaveTextContent('+2.50');
    fireEvent.click(c);
    expect(fn).toHaveBeenCalledOnce();
  });
});

describe('StatusBadge', () => {
  it.each([
    [{ kind: 'payment', value: 'pending' }, 'Pago pendiente'],
    [{ kind: 'payment', value: 'paid' }, 'Pagado'],
    [{ kind: 'delivery', value: 'pending' }, 'Por entregar'],
    [{ kind: 'delivery', value: 'on_the_way' }, 'En camino'],
    [{ kind: 'delivery', value: 'delivered' }, 'Entregado'],
  ] as const)('%j → %s', (props, text) => {
    render(<StatusBadge {...props} />);
    expect(screen.getByText(text)).toBeTruthy();
  });

  it('anulado', () => {
    render(<StatusBadge kind="voided" />);
    expect(screen.getByText('Anulado')).toBeTruthy();
  });
});

describe('Dialog', () => {
  it('no pinta nada cerrado', () => {
    render(<Dialog open={false} title="Rol armado" onClose={() => {}}>x</Dialog>);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('abierto: título, pie, Esc cierra y el foco entra', () => {
    const fn = vi.fn();
    render(
      <Dialog open title="Rol armado" subtitle="Elige" onClose={fn} footer={<span>Pie</span>}>
        <button>Dentro</button>
      </Dialog>,
    );
    const d = screen.getByRole('dialog', { name: 'Rol armado' });
    expect(d).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Pie')).toBeTruthy();
    expect(d.contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement ?? d, { key: 'Escape' });
    expect(fn).toHaveBeenCalledOnce();
  });

  it('la X «Cerrar» llama a onClose y el foco inicial sigue en el contenido', () => {
    const fn = vi.fn();
    render(
      <Dialog open title="Caja" onClose={fn}>
        <button>Dentro</button>
      </Dialog>,
    );
    expect(document.activeElement).toHaveTextContent('Dentro');
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(fn).toHaveBeenCalledOnce();
  });

  it('el fondo cierra solo si el toque empieza y termina en el fondo', () => {
    const fn = vi.fn();
    render(<Dialog open title="T" onClose={fn}><input aria-label="Campo" /></Dialog>);
    const overlay = document.querySelector('.p-overlay')!;
    const inside = screen.getByLabelText('Campo');
    // Empieza dentro (p. ej. seleccionando texto) y termina en el fondo: no cierra.
    fireEvent.mouseDown(inside);
    fireEvent.mouseUp(overlay);
    fireEvent.click(overlay);
    expect(fn).not.toHaveBeenCalled();
    // Empieza en el fondo y termina dentro: tampoco.
    fireEvent.mouseDown(overlay);
    fireEvent.mouseUp(inside);
    fireEvent.click(overlay);
    expect(fn).not.toHaveBeenCalled();
    // Solo apretar el botón tampoco cierra: falta soltarlo.
    fireEvent.mouseDown(overlay);
    expect(fn).not.toHaveBeenCalled();
    fireEvent.mouseUp(overlay);
    expect(fn).toHaveBeenCalledOnce();
  });

  it('Tab no sale de la ventana', () => {
    render(<Dialog open title="T" onClose={() => {}}><button>Uno</button></Dialog>);
    const d = screen.getByRole('dialog');
    const focusables = d.querySelectorAll<HTMLElement>('button');
    const last = focusables[focusables.length - 1];
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(d.contains(document.activeElement)).toBe(true);
  });
});

describe('Toast', () => {
  it('éxito es status y error es alert, con acción', () => {
    const run = vi.fn();
    render(
      <>
        <Toast kind="ok" text="Pedido registrado" onDismiss={() => {}} />
        <Toast kind="error" text="No se pudo" action={{ label: 'Reintentar', run }} onDismiss={() => {}} />
      </>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Pedido registrado');
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(run).toHaveBeenCalledOnce();
  });
});

describe('Skeleton y Spinner', () => {
  it('cuenta los ítems y marca aria', () => {
    render(<Skeleton variant="row" count={3} />);
    const c = document.querySelector('[data-skeleton]');
    expect(c).toHaveAttribute('aria-busy', 'true');
    expect(c).toHaveAttribute('aria-label', 'Actualizando');
    expect(document.querySelectorAll('[data-skeleton] [data-skeleton-item]')).toHaveLength(3);
  });

  it('Spinner se dibuja', () => {
    render(<Spinner size="lg" />);
    expect(document.querySelector('[data-spinner]')).not.toBeNull();
  });
});

describe('StatCard', () => {
  it('muestra etiqueta, valor y variación', () => {
    render(<StatCard label="Ventas de hoy" value="S/ 1,234.50" delta="+12 % vs ayer" />);
    expect(screen.getByText('Ventas de hoy')).toBeTruthy();
    expect(screen.getByText('S/ 1,234.50')).toBeTruthy();
    expect(screen.getByText('+12 % vs ayer')).toBeTruthy();
  });
});
