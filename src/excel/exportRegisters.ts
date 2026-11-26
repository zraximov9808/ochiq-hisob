import type { Doc, Entry } from '../engine/types';
import { tr } from '../i18n/useT';
import { downloadBlob } from '../store/fileIO';
import { getState } from '../store/store';
import { MONTH_NAMES, type RegisterOpts } from '../engine/registers';
import { buildRegisterWorkbook } from './registerWorkbook';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const T = (s: string) => tr(s, getState().ui.script);
const NAMES = { journal: 'jurnal', book: 'kitob', chess: 'shaxmatka', monthly: 'oylar', statement: 'jamlanma-qaydnoma' } as const;

function fileName(doc: Doc, o: RegisterOpts): string {
  const company = doc.company.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'hisob';
  // the monthly summary always covers the year; only the book and the monthly summary belong to one account
  const period = o.kind === 'monthly' ? String(doc.year) : o.month ? MONTH_NAMES[o.month - 1].toLowerCase() : `${doc.year}-${o.quarter ?? 4}`;
  const account = o.kind === 'book' || o.kind === 'monthly' ? o.account : undefined;
  return [company, NAMES[o.kind], account, period].filter(Boolean).join('-') + '.xlsx';
}

/** Downloads one register in the sample layout. */
export async function exportRegister(o: RegisterOpts, doc: Doc): Promise<void> {
  const wb = await buildRegisterWorkbook(o, doc, T);
  const buf = await wb.xlsx.writeBuffer();
  downloadBlob(new Blob([buf], { type: XLSX }), fileName(doc, o));
}

/** The journal as shown (month and filters applied). */
export function exportJournal(doc: Doc, month: number, rows: Entry[]): Promise<void> {
  return exportRegister({ kind: 'journal', month: month || undefined, rows }, doc);
}
