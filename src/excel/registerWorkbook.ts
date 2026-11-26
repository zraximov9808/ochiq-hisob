import ExcelJS from 'exceljs';
import { accountName } from '../engine/accounts';
import type { Unit } from '../engine/money';
import { formatDate, type Quarter } from '../engine/period';
import { accountBook, chessboard, monthlySummary, periodDates, statementChecks, type PeriodSel } from '../engine/registers';
import { trialBalanceFor } from '../engine/trialBalance';
import type { Doc, Entry } from '../engine/types';

export type Tr = (s: string) => string;
export type RegisterKind = 'journal' | 'book' | 'chess' | 'monthly' | 'statement';

export interface RegisterOpts {
  kind: RegisterKind;
  /** 1–12 for one month; otherwise `quarter` (cumulative), else the whole year. */
  month?: number;
  quarter?: Quarter;
  /** Account of the book and of the monthly summary. */
  account?: string;
  /** Registers other than the journal: thousands of so'm or so'm (the journal is always in so'm). */
  unit?: Unit;
  /** Summary statement: show subaccounts under their account. */
  subs?: boolean;
  /** Journal: the rows as shown (filtered); all entries of the period otherwise. */
  rows?: Entry[];
}

export const MONTH_NAMES = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr'];
const QUARTER_NAME: Record<Quarter, string> = { 1: 'I chorak', 2: 'yarim yil', 3: '9 oy', 4: 'yillik' };

const NAVY = 'FF1F3864';
const NUMS = 'FFDCE6F2';
const CREAM = 'FFFFF8E5';
const TOTAL = 'FFE7E9EE';
const thin = { style: 'thin' as const, color: { argb: 'FF9AA9BF' } };
const border = { top: thin, left: thin, bottom: thin, right: thin };
const fill = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } });

export function periodSel(o: RegisterOpts): PeriodSel {
  return o.month ? { kind: 'month', month: o.month } : { kind: 'quarter', quarter: o.quarter ?? 4 };
}

/** "2026 yil yanvar oyi uchun", "2026 yil, 9 oy". */
export function periodLabel(year: number, o: RegisterOpts): string {
  if (o.month) return `${year} yil ${MONTH_NAMES[o.month - 1].toLowerCase()} oyi uchun`;
  return `${year} yil, ${QUARTER_NAME[o.quarter ?? 4]}`;
}

/** A money value as written in the sheet: so'm with tiyin, or thousands with one decimal; zero is left blank. */
const money = (tiyin: number, unit: Unit, blankZero = true): number | null => {
  if (blankZero && !tiyin) return null;
  return unit === 'ming' ? Math.round(tiyin / 10_000) / 10 : Math.round(tiyin) / 100;
};
const fmt = (unit: Unit) => (unit === 'ming' ? '#,##0.0' : '#,##0.00');
const split = (net: number): [number, number] => (net >= 0 ? [net, 0] : [0, -net]);

function sheet(wb: ExcelJS.Workbook, name: string, widths: number[]) {
  const ws = wb.addWorksheet(name.slice(0, 31));
  ws.columns = widths.map((width) => ({ width }));
  return ws;
}

/** Centered navy title lines across the table width; returns the next free row. */
function titles(ws: ExcelJS.Worksheet, lines: string[], width: number, from = 1): number {
  lines.forEach((text, i) => {
    const r = from + i;
    ws.mergeCells(r, 1, r, width);
    const c = ws.getCell(r, 1);
    c.value = text;
    c.font = { bold: true, size: i === 0 ? 12 : 11, color: { argb: NAVY } };
    c.alignment = { horizontal: 'center' };
  });
  return from + lines.length + 1;
}

/** Header cells (merged where asked), navy with white bold text. */
function header(ws: ExcelJS.Worksheet, cells: Array<{ r: number; c: number; r2?: number; c2?: number; text: string }>) {
  for (const h of cells) {
    if ((h.r2 ?? h.r) !== h.r || (h.c2 ?? h.c) !== h.c) ws.mergeCells(h.r, h.c, h.r2 ?? h.r, h.c2 ?? h.c);
    const cell = ws.getCell(h.r, h.c);
    cell.value = h.text;
  }
}

function paintHeader(ws: ExcelJS.Worksheet, fromRow: number, toRow: number, width: number) {
  for (let r = fromRow; r <= toRow; r++)
    for (let c = 1; c <= width; c++) {
      const cell = ws.getCell(r, c);
      cell.fill = fill(NAVY);
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      cell.border = border;
    }
}

function numberRow(ws: ExcelJS.Worksheet, r: number, width: number) {
  const row = ws.getRow(r);
  for (let c = 1; c <= width; c++) {
    const cell = row.getCell(c);
    cell.value = c;
    cell.fill = fill(NUMS);
    cell.font = { bold: true, color: { argb: NAVY }, size: 9 };
    cell.alignment = { horizontal: 'center' };
    cell.border = border;
  }
}

function dataRow(ws: ExcelJS.Worksheet, r: number, values: Array<string | number | null>, opts: { numFrom: number; numFmt: string; cream?: boolean; bold?: boolean; shade?: string }) {
  const row = ws.getRow(r);
  values.forEach((v, i) => {
    const cell = row.getCell(i + 1);
    cell.value = v;
    cell.border = border;
    if (i + 1 >= opts.numFrom && typeof v === 'number') {
      cell.numFmt = opts.numFmt;
      cell.alignment = { horizontal: 'right' };
    }
    if (opts.cream) cell.fill = fill(CREAM);
    if (opts.shade) cell.fill = fill(opts.shade);
  });
  if (opts.bold) row.font = { bold: true, color: { argb: NAVY } };
}

function signatures(ws: ExcelJS.Worksheet, r: number, doc: Doc, tr: Tr) {
  ws.getCell(r, 2).value = `${tr('Rahbar')}: ____________ (${tr('imzo')})   ${doc.company.director || '____________ (F.I.O.)'}`;
  ws.getCell(r + 2, 2).value = `${tr('Buxgalter')}: ____________ (${tr('imzo')})   ${doc.company.accountant || '____________ (F.I.O.)'}`;
}

const company = (doc: Doc) => doc.company.name || '';

function journal(wb: ExcelJS.Workbook, doc: Doc, o: RegisterOpts, tr: Tr) {
  const { from, to } = periodDates(doc.year, periodSel(o));
  const rows =
    o.rows ??
    doc.entries
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => e.date >= from && e.date <= to)
      .sort((a, b) => a.e.date.localeCompare(b.e.date) || a.i - b.i)
      .map((x) => x.e);
  const ws = sheet(wb, tr('Jurnal'), [6, 12, 26, 48, 18, 10, 10]);
  let r = titles(ws, [company(doc), tr('Moliyaviy-xo‘jalik operatsiyalarini qayd etish'), tr('JURNALI'), tr(periodLabel(doc.year, o))].filter(Boolean), 7);
  header(ws, [
    { r, c: 1, r2: r + 1, text: tr('T/r') },
    { r, c: 2, r2: r + 1, text: tr('Sana') },
    { r, c: 3, r2: r + 1, text: tr('Boshlang‘ich hisob hujjatining nomi va raqami') },
    { r, c: 4, r2: r + 1, text: tr('Operatsiyaning mazmuni') },
    { r, c: 5, r2: r + 1, text: tr('Summa') },
    { r, c: 6, c2: 7, text: tr('Schyotlar korrespondensiyasi') },
    { r: r + 1, c: 6, text: tr('debet') },
    { r: r + 1, c: 7, text: tr('kredit') },
  ]);
  paintHeader(ws, r, r + 1, 7);
  ws.getRow(r).height = 30;
  numberRow(ws, r + 2, 7);
  ws.views = [{ state: 'frozen', ySplit: r + 2 }];
  r += 3;
  rows.forEach((e, i) => dataRow(ws, r++, [i + 1, formatDate(e.date), e.doc ?? '', e.text, money(e.amount, 'som', false), e.debit, e.credit], { numFrom: 5, numFmt: fmt('som'), cream: true }));
  const total = rows.reduce((s, e) => s + e.amount, 0);
  dataRow(ws, r, ['', '', '', tr('Jami'), money(total, 'som', false), '', ''], { numFrom: 5, numFmt: fmt('som'), bold: true, shade: TOTAL });
}

function book(wb: ExcelJS.Workbook, doc: Doc, o: RegisterOpts, tr: Tr) {
  const unit = o.unit ?? 'ming';
  const account = (o.account ?? '5110').trim();
  const { from, to } = periodDates(doc.year, periodSel(o));
  const b = accountBook(doc, account, from, to);
  const name = account.includes('.') ? accountName(account, doc.subaccounts) : tr(accountName(account));
  const ws = sheet(wb, `${tr('Kitob')} ${account}`, [6, 12, 24, 40, 15, 10, 10, 15, 15]);
  let r = titles(
    ws,
    [company(doc), tr('Moliyaviy-xo‘jalik operatsiyalarini hisobga olish'), `${tr('KITOBI')} (${tr(unit === 'ming' ? 'ming so‘mda' : 'so‘mda')})`, `${tr('Schyot raqami va nomi')}: ${account} ${name}`, tr(periodLabel(doc.year, o))].filter(Boolean),
    9,
  );
  header(ws, [
    { r, c: 1, r2: r + 1, text: tr('T/r') },
    { r, c: 2, r2: r + 1, text: tr('Sana') },
    { r, c: 3, r2: r + 1, text: tr('Boshlang‘ich hisob hujjatining nomi va raqami') },
    { r, c: 4, r2: r + 1, text: tr('Operatsiyaning mazmuni') },
    { r, c: 5, r2: r + 1, text: tr('Summa') },
    { r, c: 6, c2: 7, text: tr('Schyotlar korrespondensiyasi') },
    { r, c: 8, c2: 9, text: tr('Qoldiq') },
    { r: r + 1, c: 6, text: tr('debet') },
    { r: r + 1, c: 7, text: tr('kredit') },
    { r: r + 1, c: 8, text: tr('debet') },
    { r: r + 1, c: 9, text: tr('kredit') },
  ]);
  paintHeader(ws, r, r + 1, 9);
  ws.getRow(r).height = 30;
  numberRow(ws, r + 2, 9);
  ws.views = [{ state: 'frozen', ySplit: r + 2 }];
  r += 3;
  const [oDr, oCr] = split(b.opening);
  dataRow(ws, r++, ['', '', tr('Jami aylanma'), tr('Davr boshiga qoldiq'), null, money(b.dr, unit), money(b.cr, unit), money(oDr, unit), money(oCr, unit)], {
    numFrom: 5,
    numFmt: fmt(unit),
    bold: true,
    shade: TOTAL,
  });
  for (const row of b.rows) {
    const [dr, cr] = split(row.balance);
    dataRow(ws, r++, [row.n, formatDate(row.date), row.doc, row.text, money(row.amount, unit), row.debit, row.credit, money(dr, unit), money(cr, unit)], { numFrom: 5, numFmt: fmt(unit), cream: true });
  }
  const [cDr, cCr] = split(b.closing);
  dataRow(ws, r, ['', '', '', tr('Davr oxiriga qoldiq'), null, null, null, money(cDr, unit), money(cCr, unit)], { numFrom: 5, numFmt: fmt(unit), bold: true, shade: TOTAL });
}

function chess(wb: ExcelJS.Workbook, doc: Doc, o: RegisterOpts, tr: Tr) {
  const unit = o.unit ?? 'ming';
  const { from, to } = periodDates(doc.year, periodSel(o));
  const c = chessboard(doc, from, to);
  const width = 3 + c.credits.length;
  const ws = sheet(wb, tr('Shaxmatka'), [8, 34, 16, ...c.credits.map(() => 13)]);
  let r = titles(ws, [company(doc), tr('SCHYOTLAR KORRESPONDENSIYASI (SHAXMATKA)'), `${tr(periodLabel(doc.year, o))} · ${tr(unit === 'ming' ? 'ming so‘mda' : 'so‘mda')}`].filter(Boolean), width);
  const check = ws.getCell(r - 1, 3);
  check.value = c.matchesLedger ? tr('✓ Balans aylanmasiga teng') : tr('! Balans aylanmasiga teng emas');
  check.font = { bold: true, color: { argb: c.matchesLedger ? 'FF1D8A57' : 'FFC0392B' } };
  header(ws, [
    { r, c: 1, r2: r + 1, c2: 2, text: `${tr('Debet')} ↓  /  ${tr('Kredit')} →` },
    { r, c: 3, text: tr('Jami') },
    { r: r + 1, c: 3, text: tr('debet bo‘yicha') },
    ...c.credits.flatMap((code, i) => [
      { r, c: 4 + i, text: code },
      { r: r + 1, c: 4 + i, text: tr(accountName(code)) },
    ]),
  ]);
  paintHeader(ws, r, r + 1, width);
  ws.getRow(r + 1).height = 60;
  ws.views = [{ state: 'frozen', ySplit: r + 1, xSplit: 3 }];
  r += 2;
  dataRow(ws, r++, ['', tr('Jami kredit bo‘yicha'), money(c.total, unit), ...c.credits.map((k) => money(c.colTotal(k), unit))], { numFrom: 3, numFmt: fmt(unit), bold: true, shade: TOTAL });
  for (const d of c.debits)
    dataRow(ws, r++, [d, tr(accountName(d)), money(c.rowTotal(d), unit), ...c.credits.map((k) => money(c.cell(d, k), unit))], { numFrom: 3, numFmt: fmt(unit) });
}

function monthly(wb: ExcelJS.Workbook, doc: Doc, o: RegisterOpts, tr: Tr) {
  const unit = o.unit ?? 'ming';
  const account = (o.account ?? '5110').trim();
  const m = monthlySummary(doc, account);
  const name = account.includes('.') ? accountName(account, doc.subaccounts) : tr(accountName(account));
  const width = 1 + m.corr.length + 1 + 4;
  const ws = sheet(wb, `${tr('Oylar')} ${account}`, [14, ...m.corr.map(() => 15), 16, 15, 15, 15, 15]);
  let r = titles(ws, [company(doc), `${account} ${name}`.toUpperCase(), `${doc.year} ${tr('yil')} · ${tr(unit === 'ming' ? 'ming so‘mda' : 'so‘mda')}`].filter(Boolean), width);
  const k = m.corr.length;
  header(ws, [
    { r, c: 1, r2: r + 1, text: tr('Sana') },
    { r, c: 2, c2: 2 + k, text: `${tr('Hisobvaraqlar kreditidan')} ${account} ${tr('hisobvaraq debetiga')}:` },
    ...m.corr.map((code, i) => ({ r: r + 1, c: 2 + i, text: code })),
    { r: r + 1, c: 2 + k, text: tr('Boshqa schyotlar') },
    { r, c: 3 + k, text: tr('Debet') },
    { r: r + 1, c: 3 + k, text: tr('bo‘yicha jami') },
    { r, c: 4 + k, text: tr('Kredit') },
    { r: r + 1, c: 4 + k, text: tr('bo‘yicha jami') },
    { r, c: 5 + k, c2: 6 + k, text: tr('Qoldiq') },
    { r: r + 1, c: 5 + k, text: tr('d-t') },
    { r: r + 1, c: 6 + k, text: tr('k-t') },
  ]);
  paintHeader(ws, r, r + 1, width);
  ws.getRow(r).height = 30;
  r += 2;
  const [oDr, oCr] = split(m.opening);
  dataRow(ws, r++, [tr('Yil boshiga qoldiq'), ...m.corr.map(() => null), null, null, null, money(oDr, unit), money(oCr, unit)], { numFrom: 2, numFmt: fmt(unit), bold: true });
  for (const row of m.months) {
    const [dr, cr] = split(row.closing);
    dataRow(ws, r++, [tr(MONTH_NAMES[row.month - 1]), ...m.corr.map((code) => money(row.byCorr[code], unit)), money(row.other, unit), money(row.dr, unit), money(row.cr, unit), money(dr, unit), money(cr, unit)], {
      numFrom: 2,
      numFmt: fmt(unit),
    });
  }
  dataRow(ws, r, [tr('Jami'), ...m.corr.map((code) => money(m.totals.byCorr[code], unit)), money(m.totals.other, unit), money(m.totals.dr, unit), money(m.totals.cr, unit), null, null], {
    numFrom: 2,
    numFmt: fmt(unit),
    bold: true,
    shade: TOTAL,
  });
}

function statement(wb: ExcelJS.Workbook, doc: Doc, o: RegisterOpts, tr: Tr) {
  const unit = o.unit ?? 'ming';
  const { from, to } = periodDates(doc.year, periodSel(o));
  const tb = trialBalanceFor(doc, from, to);
  const ok = statementChecks(tb);
  const ws = sheet(wb, tr('Jamlanma qaydnoma'), [9, 52, 16, 16, 16, 16, 16, 16]);
  let r = titles(
    ws,
    [company(doc), tr('Moliyaviy-xo‘jalik operatsiyalarini hisobga olish jamlanma'), `${tr('QAYDNOMASI')} (${tr(unit === 'ming' ? 'ming so‘mda' : 'so‘mda')})`, tr(periodLabel(doc.year, o))].filter(Boolean),
    8,
  );
  const marks: Array<[number, boolean, string]> = [
    [3, ok.opening, 'boshlang‘ich teng'],
    [5, ok.turnover, 'aylanma teng'],
    [7, ok.closing, 'oxirgi qoldiq teng'],
  ];
  for (const [c, good, text] of marks) {
    const cell = ws.getCell(r - 1, c);
    cell.value = `${good ? '✓' : '!'} ${tr(text)}`;
    cell.font = { bold: true, color: { argb: good ? 'FF1D8A57' : 'FFC0392B' } };
  }
  const t = tb.totals;
  dataRow(ws, r++, ['', tr('JAMI'), ...[t.openDr, t.openCr, t.dr, t.cr, t.closeDr, t.closeCr].map((v) => money(v, unit, false))], { numFrom: 3, numFmt: fmt(unit), bold: true, shade: TOTAL });
  header(ws, [
    { r, c: 1, r2: r + 1, c2: 2, text: tr('Schyotning raqami va nomi') },
    { r, c: 3, c2: 4, text: tr('Hisobot boshiga qoldiq') },
    { r, c: 5, c2: 6, text: tr('Schyotlar bo‘yicha jami aylanma') },
    { r, c: 7, c2: 8, text: tr('Hisobot oxiriga qoldiq') },
    ...[3, 4, 5, 6, 7, 8].map((c) => ({ r: r + 1, c, text: tr(c % 2 ? 'Debet' : 'Kredit') })),
  ]);
  paintHeader(ws, r, r + 1, 8);
  ws.views = [{ state: 'frozen', ySplit: r + 1 }];
  r += 2;
  for (const row of tb.rows) {
    if (row.level === 'sub' && !o.subs) continue;
    dataRow(ws, r++, [row.code, row.level === 'sub' ? row.name : tr(row.name), ...[row.openDr, row.openCr, row.dr, row.cr, row.closeDr, row.closeCr].map((v) => money(v, unit))], {
      numFrom: 3,
      numFmt: fmt(unit),
    });
    if (row.level === 'syn') for (const c of [7, 8]) ws.getCell(r - 1, c).font = { bold: true, color: { argb: NAVY } };
  }
  signatures(ws, r + 2, doc, tr);
}

/** One register as a workbook, laid out like the sample sheets. */
export async function buildRegisterWorkbook(o: RegisterOpts, doc: Doc, tr: Tr): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Ochiq Hisob';
  wb.created = new Date();
  ({ journal, book, chess, monthly, statement })[o.kind](wb, doc, o, tr);
  return wb;
}
