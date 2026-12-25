import { createStore } from 'zustand/vanilla';
// Solo tipos: nada del servidor llega al navegador.
import type { Report } from '../../../server/reports/service';

export interface ReportRange {
  from: string;
  to: string;
}
export type RangePreset = 'today' | 'week' | 'month' | 'custom';

export interface ReportsApi {
  get(range: ReportRange): Promise<Report>;
  /** Descarga el Excel del rango; lanza Error(mensaje) si el servidor lo rechaza. */
  exportXlsx(range: ReportRange): Promise<void>;
}

export interface ReportsState {
  report: Report;
  range: ReportRange;
  preset: RangePreset;
  status: 'idle' | 'loading';
  /** Sube cada vez que llega un reporte nuevo (la vista lo usa para el fundido). */
  version: number;
  exporting: boolean;
  setRange: (preset: RangePreset, range: ReportRange) => Promise<void>;
  exportExcel: () => Promise<void>;
}

// Estado de /panel/reportes. Al cambiar el rango se pide el reporte otra vez; si falla,
// queda el reporte y el rango de antes y sale un aviso. La última petición gana.
export function createReportsStore(
  api: ReportsApi,
  initial: { report: Report; range: ReportRange; preset: RangePreset },
  onError: (msg: string) => void,
) {
  let seq = 0;
  return createStore<ReportsState>((set, get) => ({
    report: initial.report,
    range: initial.range,
    preset: initial.preset,
    status: 'idle',
    version: 0,
    exporting: false,

    setRange: async (preset, range) => {
      const req = ++seq;
      const prev = { range: get().range, preset: get().preset };
      set({ preset, range, status: 'loading' });
      try {
        const report = await api.get(range);
        if (req !== seq) return;
        set((s) => ({ report, status: 'idle', version: s.version + 1 }));
      } catch (e) {
        if (req !== seq) return;
        set({ ...prev, status: 'idle' });
        onError(e instanceof Error ? e.message : 'No se pudo cargar el reporte');
      }
    },

    exportExcel: async () => {
      if (get().exporting) return; // doble toque: se ignora
      set({ exporting: true });
      try {
        await api.exportXlsx(get().range);
      } catch (e) {
        onError(e instanceof Error ? e.message : 'No se pudo exportar el Excel');
      } finally {
        set({ exporting: false });
      }
    },
  }));
}
