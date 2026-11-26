import { describe, expect, test } from 'vitest';
import { accountBook, chessboard, monthlySummary, periodDates, statementChecks } from './registers';
import { buildTrialBalance } from './trialBalance';
import { emptyDoc, type Doc, type Entry } from './types';

/** Thousands of so'm in tiyin. */
const K = 100_000;
let n = 0;
const e = (date: string, doc: string, text: string, amount: number, debit: string, credit: string): Entry => ({ id: `s${++n}`, date, doc, text, debit, credit, amount: Math.round(amount * K) });

/** The January sample ("Namuna Savdo", test variant): opening balances and the 19 journal entries. */
function sample(): Doc {
  const d = emptyDoc(2026);
  const open = (account: string, v: number) => ({ account, debit: v > 0 ? v * K : 0, credit: v < 0 ? -v * K : 0 });
  d.opening = [open('0130', 120_000), open('0230', -30_000), open('2910', 80_000), open('4010', 25_000), open('5010', 2_000), open('5110', 45_000), open('6010', -40_000), open('6412', -5_000), open('6710', -12_000), open('8330', -100_000), open('8720', -85_000)];
  d.entries = [
    e('2026-01-03', 'T/t №101', 'Mol yetkazib beruvchiga to‘lov', 40_000, '6010', '5110'),
    e('2026-01-05', 'ESF №111', 'Tovar keldi', 60_000, '2910', '6010'),
    e('2026-01-05', 'ESF №111', 'Tovar bo‘yicha QQS', 7_200, '4412', '6010'),
    e('2026-01-08', 'Bank ko‘chirmasi', 'Xaridordan tushum', 25_000, '5110', '4010'),
    e('2026-01-12', 'ESF №121', 'Tovar sotildi', 80_000, '4010', '9020'),
    e('2026-01-12', 'ESF №121', 'Sotilgan tovar QQS', 9_600, '4010', '6412'),
    e('2026-01-12', 'Hisobot', 'Sotilgan tovar tannarxi', 55_000, '9120', '2910'),
    e('2026-01-15', 'Chek', 'Naqd pul olindi', 1_000, '5010', '5110'),
    e('2026-01-18', 'Avans hisoboti', 'Xo‘jalik xarajatlari', 800, '9430', '5010'),
    e('2026-01-25', 'Vedomost', 'Ish haqi hisoblandi', 15_000, '9420', '6710'),
    e('2026-01-25', 'Vedomost', 'JShDS ushlandi 12%', 1_800, '6710', '6411'),
    e('2026-01-25', 'Vedomost', 'Ijtimoiy soliq 12%', 1_800, '9420', '6521'),
    e('2026-01-26', 'T/t', 'Ish haqi to‘landi', 12_000, '6710', '5110'),
    e('2026-01-26', 'T/t', 'JShDS to‘landi', 1_800, '6411', '5110'),
    e('2026-01-26', 'T/t', 'Ijtimoiy soliq to‘landi', 1_800, '6521', '5110'),
    e('2026-01-27', 'Hisob-kitob', 'Kirim QQSi hisobga olindi', 7_200, '6412', '4412'),
    e('2026-01-27', 'T/t', 'QQS to‘landi', 7_400, '6412', '5110'),
    e('2026-01-28', 'Hisob-kitob', 'Asosiy vosita eskirishi (yanvar)', 1_000, '9420', '0230'),
    e('2026-01-28', 'Bank ko‘chirmasi', 'Bank xizmati', 200, '9430', '5110'),
  ];
  return d;
}

const jan = periodDates(2026, { kind: 'month', month: 1 });

describe('registers on the January sample', () => {
  test('periods: a month, or the quarters counted from the start of the year', () => {
    expect(jan).toEqual({ from: '2026-01-01', to: '2026-01-31' });
    expect(periodDates(2026, { kind: 'month', month: 2 })).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodDates(2026, { kind: 'quarter', quarter: 2 })).toEqual({ from: '2026-01-01', to: '2026-06-30' });
  });

  test('5110 book: opening 45 000, January turnover 25 000 / 64 200, closing 5 800', () => {
    const b = accountBook(sample(), '5110', jan.from, jan.to);
    expect(b.opening).toBe(45_000 * K);
    expect([b.dr, b.cr]).toEqual([25_000 * K, 64_200 * K]);
    expect(b.closing).toBe(5_800 * K);
  });

  test('running balance after each row, with the other side of each entry', () => {
    const b = accountBook(sample(), '5110', jan.from, jan.to);
    expect(b.rows.map((r) => r.balance / K)).toEqual([5_000, 30_000, 29_000, 17_000, 15_200, 13_400, 6_000, 5_800]);
    expect(b.rows.map((r) => r.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(b.rows[0]).toMatchObject({ date: '2026-01-03', doc: 'T/t №101', debit: '6010', credit: '5110', amount: 40_000 * K });
  });

  test('a credit balance stays on the credit side (6010)', () => {
    const b = accountBook(sample(), '6010', jan.from, jan.to);
    expect(b.opening).toBe(-40_000 * K);
    expect(b.rows.map((r) => r.balance / K)).toEqual([0, -60_000, -67_200]);
    expect(b.closing).toBe(-67_200 * K);
  });

  test('a book for a later month starts from the balance at that month’s start', () => {
    const doc = sample();
    doc.entries.push(e('2026-02-03', 'T/t №201', 'Mol yetkazib beruvchiga to‘lov', 67_200, '6010', '5110'));
    const feb = periodDates(2026, { kind: 'month', month: 2 });
    const b = accountBook(doc, '5110', feb.from, feb.to);
    expect(b.opening).toBe(5_800 * K);
    expect(b.rows.map((r) => r.balance / K)).toEqual([-61_400]);
  });

  test('a subaccount book takes only that subaccount; the 4-digit account takes all of them', () => {
    const doc = sample();
    doc.entries.push(e('2026-01-20', 'ESF №130', 'Tovar sotildi', 10, '4010.01', '9020'), e('2026-01-21', 'ESF №131', 'Tovar sotildi', 20, '4010.02', '9020'));
    expect(accountBook(doc, '4010.01', jan.from, jan.to).dr).toBe(10 * K);
    expect(accountBook(doc, '4010', jan.from, jan.to).dr).toBe((80_000 + 9_600 + 10 + 20) * K);
  });

  test('an entry between two subaccounts of the book’s account moves nothing', () => {
    const doc = sample();
    doc.entries.push(e('2026-01-22', '', 'Qayta guruhlash', 5, '4010.01', '4010.02'));
    const b = accountBook(doc, '4010', jan.from, jan.to);
    const last = b.rows[b.rows.length - 1];
    expect(last.balance).toBe(b.rows[b.rows.length - 2].balance);
  });

  test('chessboard cells and totals equal the journal', () => {
    const c = chessboard(sample(), jan.from, jan.to);
    expect(c.cell('6010', '5110')).toBe(40_000 * K);
    expect(c.cell('9420', '6710')).toBe(15_000 * K);
    expect(c.rowTotal('9420')).toBe(17_800 * K);
    expect(c.rowTotal('5110')).toBe(25_000 * K);
    expect(c.colTotal('5110')).toBe(64_200 * K);
    expect(c.total).toBe(328_600 * K);
    expect(c.matchesLedger).toBe(true);
    expect(c.debits).toContain('9430');
    expect(c.credits).toContain('0230');
  });

  test('monthly summary of 5110: January 25 000 from 4010, credit 64 200, closing 5 800', () => {
    const m = monthlySummary(sample(), '5110');
    expect(m.opening).toBe(45_000 * K);
    expect(m.corr).toEqual(['4010']);
    expect(m.months[0]).toMatchObject({ month: 1, dr: 25_000 * K, cr: 64_200 * K, closing: 5_800 * K, other: 0 });
    expect(m.months[0].byCorr['4010']).toBe(25_000 * K);
    expect(m.months[1]).toMatchObject({ month: 2, dr: 0, cr: 0, closing: 5_800 * K });
    expect([m.totals.dr, m.totals.cr]).toEqual([25_000 * K, 64_200 * K]);
  });

  test('summary statement checks: opening, turnover and closing totals are equal', () => {
    const tb = buildTrialBalance(sample(), 1);
    expect(statementChecks(tb)).toEqual({ opening: true, turnover: true, closing: true });
    expect(tb.totals.openDr).toBe(272_000 * K);
  });
});
