import { describe, expect, test } from 'vitest';
import { accountBook, chessboard, monthlySummary, periodDates, statementChecks } from './registers';
import { buildTrialBalance } from './trialBalance';
import { K, januarySample as sample, kEntry as e } from './testDoc';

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

  test('off-balance entries stay out of the chessboard, which then agrees with the statement', () => {
    const doc = sample();
    doc.entries.push(e('2026-01-29', 'Dalolatnoma', 'Komissiyaga tovar qabul qilindi', 50_000, '004', '000'));
    const c = chessboard(doc, jan.from, jan.to);
    expect(c.total).toBe(328_600 * K);
    expect(c.debits).not.toContain('004');
    expect(c.matchesLedger).toBe(true);
    expect(c.offBalance).toBe(50_000 * K);
  });

  test('the chessboard check fails when an entry mixes a balance and an off-balance account', () => {
    const doc = sample();
    doc.entries.push(e('2026-01-29', '', 'Xato provodka', 10, '001', '5110'));
    expect(chessboard(doc, jan.from, jan.to).matchesLedger).toBe(false);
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
