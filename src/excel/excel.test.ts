import { describe, expect, test } from 'vitest';
import { runChecks } from '../engine/checks';
import { M, entry, referenceDoc } from '../engine/testDoc';
import { setFormName, setFormValue } from '../forms/values';
import { toCyrillic } from '../i18n/translit';
import { buildFormsWorkbook } from './formWorkbook';
import { buildRegisterWorkbook } from './registerWorkbook';
import { januarySample } from '../engine/testDoc';
import { parseJournalRows, parseOpeningRows } from './parse';
import { buildFormWorkbook } from './workbooks';

describe('parseJournalRows', () => {
  test('finds the header row and reads dates, accounts and amounts', () => {
    const rows = [
      ['Jurnal 2026'],
      ['Sana', 'Mazmun', 'Debet', 'Kredit', 'Summa'],
      ['05.01.2026', 'Tovar sotildi', 4010, '9020', '180 000 000'],
      [new Date(Date.UTC(2026, 0, 10)), 'Xizmat', '4010', 9030, 40000000.5],
      [46037, 'Excel sanasi', '9420', '6710', 1000],
    ];
    const r = parseJournalRows(rows);
    expect(r.errors).toEqual([]);
    expect(r.entries.map((e) => [e.date, e.debit, e.credit, e.amount])).toEqual([
      ['2026-01-05', '4010', '9020', 180 * M],
      ['2026-01-10', '4010', '9030', 4000000050],
      ['2026-01-15', '9420', '6710', 100000],
    ]);
  });

  test('reports rows it cannot read with their row number', () => {
    const r = parseJournalRows([
      ['Sana', 'Dt', 'Kt', 'Summa'],
      ['bad', '4010', '9020', 5],
    ]);
    expect(r.entries).toEqual([]);
    expect(r.errors[0]).toMatch(/2-qator/);
  });

  test('fails clearly without a recognisable header', () => {
    expect(parseJournalRows([['a', 'b']]).errors[0]).toMatch(/sarlavha/);
  });
});

test('reads the source document column', () => {
  const r = parseJournalRows([
    ['T/r', 'Sana', 'Boshlang‘ich hisob hujjatining nomi va raqami', 'Operatsiyaning mazmuni', 'Summa', 'Debet', 'Kredit'],
    [1, '03.01.2026', 'T/t №101', 'Mol yetkazib beruvchiga to‘lov', '40 000 000', '6010', '5110'],
    [2, '05.01.2026', '', 'Tovar keldi', 60000000, 2910, 6010],
  ]);
  expect(r.errors).toEqual([]);
  expect(r.entries.map((e) => [e.doc, e.text, e.debit])).toEqual([
    ['T/t №101', 'Mol yetkazib beruvchiga to‘lov', '6010'],
    [undefined, 'Tovar keldi', '2910'],
  ]);
});

test('the journal’s own Excel export reads back without complaints (number row and Jami row skipped)', () => {
  const r = parseJournalRows([
    ['NAMUNA SAVDO'],
    ['T/r', 'Sana', 'Boshlang‘ich hisob hujjatining nomi va raqami', 'Operatsiyaning mazmuni', 'Summa', 'Schyotlar korrespondensiyasi', null],
    [null, null, null, null, null, 'debet', 'kredit'],
    [1, 2, 3, 4, 5, 6, 7],
    [1, '03.01.2026', 'T/t №101', 'To‘lov', 40000000, '6010', '5110'],
    ['', '', '', 'Jami', 40000000, '', ''],
  ]);
  expect(r.errors).toEqual([]);
  expect(r.entries).toHaveLength(1);
});

describe('parseOpeningRows', () => {
  test('reads account, debit and credit balances', () => {
    const r = parseOpeningRows([
      ['Hisobvaraq', 'Debet qoldiq', 'Kredit qoldiq'],
      ['0130', 50000000, null],
      [6010, '', '40 000 000'],
    ]);
    expect(r.errors).toEqual([]);
    expect(r.opening).toEqual([
      { account: '0130', debit: 50 * 1_000_000 * 100, credit: 0 },
      { account: '6010', debit: 0, credit: 40 * 1_000_000 * 100 },
    ]);
  });
});

describe('buildFormWorkbook', () => {
  test('balance form puts line 400 in ming so‘m', async () => {
    const doc = referenceDoc();
    const wb = await buildFormWorkbook('balance', doc, 1, runChecks(doc, 1), (s) => s);
    const ws = wb.worksheets[0];
    let found: unknown[] | undefined;
    ws.eachRow((row) => {
      if (row.getCell(2).value === '400') found = [row.getCell(3).value, row.getCell(4).value];
    });
    expect(found).toEqual([250000, 250000]);
  });
});

test('excel balance totals add up from rounded lines', async () => {
  const doc = referenceDoc();
  doc.opening.push({ account: '5010', debit: 60000, credit: 0 }, { account: '5210', debit: 60000, credit: 0 }, { account: '8410', debit: 0, credit: 120000 });
  const wb = await buildFormWorkbook('balance', doc, 1, runChecks(doc, 1), (s) => s);
  const v: Record<string, unknown> = {};
  wb.worksheets[0].eachRow((row) => {
    v[String(row.getCell(2).value)] = row.getCell(3).value;
  });
  expect(v['320']).toBe(60002);
  expect(v['400']).toBe(250002);
});

describe('buildFormsWorkbook', () => {
  const codesOf = (ws: import('exceljs').Worksheet) => {
    const v: Record<string, unknown[]> = {};
    ws.eachRow((row) => {
      const code = row.getCell(2).value;
      if (typeof code === 'string' && /^\d{3,5}$/.test(code)) v[code] = Array.from({ length: ws.columnCount - 2 }, (_, i) => row.getCell(i + 3).value ?? null);
    });
    return v;
  };

  test('tax workbook has the main form and 14 annex sheets with codes', async () => {
    const doc = referenceDoc([entry('2026-01-20', '4010', '9020.1', 100, 'Sotuv'), entry('2026-01-21', '9120.1', '2910', 60, 'Tannarx')]);
    const wb = await buildFormsWorkbook('tax', doc, 4, runChecks(doc, 4), (s) => s);
    expect(wb.worksheets.map((w) => w.name)).toEqual([
      'Foyda solig‘i', '1-ilova', '2-ilova', '2.1-ilova', '2.1(a)-ilova', '2.1(b)-ilova', '3-ilova', '4-ilova', '5-ilova', '6-ilova', '7-ilova', '8-ilova', '9-ilova', '10-ilova', '11-ilova',
    ]);
    const main = codesOf(wb.worksheets[0]);
    expect(main['030']).toEqual([40_000_000]);
    expect(main['080']).toEqual([6_000_000]);
    expect(main['070']).toEqual([15]);
    expect(Object.keys(codesOf(wb.worksheets[2]))).toEqual(expect.arrayContaining(['0101', '0137', '01378']));
    expect(codesOf(wb.worksheets[6])['020']).toEqual([null]);
  });

  test('balance workbook has 3 sheets and 400 = 780', async () => {
    const doc = referenceDoc();
    const wb = await buildFormsWorkbook('balance', doc, 1, runChecks(doc, 1), (s) => s);
    expect(wb.worksheets).toHaveLength(3);
    const b1 = codesOf(wb.worksheets[0]);
    expect(b1['400']).toEqual([250_000, 250_000]);
    expect(b1['780']).toEqual(b1['400']);
    expect(codesOf(wb.worksheets[1])['790']).toEqual([null, null]);
  });

  test('no sheet merges a single cell (Excel would offer to repair the file)', async () => {
    const doc = referenceDoc();
    for (const group of ['balance', 'income', 'tax'] as const) {
      const wb = await buildFormsWorkbook(group, doc, 4, runChecks(doc, 4), (s) => s);
      for (const ws of wb.worksheets) {
        const merges = (ws.model as { merges?: string[] }).merges ?? [];
        expect(merges.filter((m) => { const [a, b] = m.split(':'); return !b || a === b; }), ws.name).toEqual([]);
      }
    }
  });

  test('overdue annex: a named row without amounts is still exported', async () => {
    const doc = referenceDoc();
    setFormName(doc, 'b1-overdue', 4, 'd-in.1', 'Mijoz MChJ');
    const wb = await buildFormsWorkbook('balance', doc, 4, runChecks(doc, 4), (s) => s);
    const names: unknown[] = [];
    wb.worksheets[2].eachRow((row) => names.push(row.getCell(2).value));
    expect(names).toContain('Mijoz MChJ');
  });

  test('closed cells print x, typed values show, Cyrillic sheet names', async () => {
    const doc = referenceDoc();
    setFormValue(doc, 'f2-budget', 1, '280', '3', 5 * M);
    const wb = await buildFormsWorkbook('income', doc, 1, runChecks(doc, 1), (s) => toCyrillic(s));
    expect(wb.worksheets.map((w) => w.name)).toEqual(['2-шакл', '2-шакл бюджет']);
    expect(codesOf(wb.worksheets[0])['010']).toEqual([null, 'x', null, 'x']);
    expect(codesOf(wb.worksheets[1])['280']).toEqual([5_000, null]);
  });
});

describe('registers in the sample layout', () => {
  const values = (ws: import('exceljs').Worksheet) => {
    const out: unknown[][] = [];
    ws.eachRow((row) => out.push(Array.from({ length: ws.columnCount }, (_, i) => row.getCell(i + 1).value ?? null)));
    return out;
  };

  test('journal sheet has the 7 numbered columns and the document column', async () => {
    const doc = januarySample();
    const wb = await buildRegisterWorkbook({ kind: 'journal', month: 1 }, doc, (s) => s);
    const rows = values(wb.worksheets[0]);
    expect(rows.some((r) => r.slice(0, 7).join(',') === '1,2,3,4,5,6,7')).toBe(true);
    const first = rows.find((r) => r[2] === 'T/t №101')!;
    expect(first).toEqual([1, '03.01.2026', 'T/t №101', 'Mol yetkazib beruvchiga to‘lov', 40_000_000, '6010', '5110']);
    expect(rows.flat()).toContain('2026 yil yanvar oyi uchun');
  });

  test('summary statement sheet: totals on top and the three checks', async () => {
    const doc = januarySample();
    const wb = await buildRegisterWorkbook({ kind: 'statement', month: 1, unit: 'ming' }, doc, (s) => s);
    const rows = values(wb.worksheets[0]);
    const flat = rows.flat().map(String);
    expect(flat).toEqual(expect.arrayContaining(['✓ boshlang‘ich teng', '✓ aylanma teng', '✓ oxirgi qoldiq teng']));
    const total = rows.find((r) => r.includes('JAMI'))!;
    expect(total.filter((v) => typeof v === 'number')).toEqual([272_000, 272_000, 328_600, 328_600, expect.any(Number), expect.any(Number)]);
    const b5110 = rows.find((r) => r[0] === '5110')!;
    expect(b5110.slice(2)).toEqual([45_000, null, 25_000, 64_200, 5_800, null]);
  });

  test('account book, chessboard and monthly summary sheets', async () => {
    const doc = januarySample();
    const book = values((await buildRegisterWorkbook({ kind: 'book', account: '5110', month: 1, unit: 'ming' }, doc, (s) => s)).worksheets[0]);
    expect(book.find((r) => r[2] === 'T/t №101')!.slice(4)).toEqual([40_000, '6010', '5110', 5_000, null]);
    const chess = values((await buildRegisterWorkbook({ kind: 'chess', month: 1, unit: 'ming' }, doc, (s) => s)).worksheets[0]);
    expect(chess.flat()).toContain('✓ Balans aylanmasiga teng');
    const monthly = values((await buildRegisterWorkbook({ kind: 'monthly', account: '5110', unit: 'ming' }, doc, (s) => s)).worksheets[0]);
    expect(monthly.find((r) => r[0] === 'Yanvar')!.filter((v) => v !== null)).toEqual(['Yanvar', 25_000, 25_000, 64_200, 5_800]);
  });
});
