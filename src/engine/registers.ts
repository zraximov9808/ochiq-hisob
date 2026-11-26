import { isOffBalance, synthetic } from './accounts';
import { yearEntries } from './ledger';
import { periodRange, type Quarter } from './period';
import { trialBalanceFor, type TrialBalance } from './trialBalance';
import type { Unit } from './money';
import type { Doc, Entry } from './types';

/** A register's period: one month, or a cumulative quarter (I chorak, yarim yil, 9 oy, yillik). */
export type PeriodSel = { kind: 'month'; month: number } | { kind: 'quarter'; quarter: Quarter };

export function periodDates(year: number, p: PeriodSel): { from: string; to: string } {
  if (p.kind === 'quarter') return periodRange(year, p.quarter);
  const mm = String(p.month).padStart(2, '0');
  const last = new Date(Date.UTC(year, p.month, 0)).getUTCDate();
  return { from: `${year}-${mm}-01`, to: `${year}-${mm}-${last}` };
}

/** A 4-digit account takes its subaccounts too; a subaccount (4010.01) only itself. */
const matcher = (account: string) => {
  const a = account.trim();
  return a.includes('.') ? (code: string) => code.trim() === a : (code: string) => synthetic(code) === a;
};

/** Entries of the year up to `to`, in date order (entries of one day keep the order they were made in). */
const ordered = (doc: Doc, to: string): Entry[] =>
  yearEntries(doc, to)
    .map((e, i) => ({ e, i }))
    .sort((a, b) => a.e.date.localeCompare(b.e.date) || a.i - b.i)
    .map((x) => x.e);

export interface BookRow {
  n: number;
  date: string;
  doc: string;
  text: string;
  amount: number;
  debit: string;
  credit: string;
  /** Net balance (debit − credit) after this entry. */
  balance: number;
}

export interface AccountBook {
  account: string;
  /** Net balances (debit − credit): positive on the debit side, negative on the credit side. */
  opening: number;
  dr: number;
  cr: number;
  closing: number;
  rows: BookRow[];
}

/** Hisobga olish kitobi: every entry on the account in the period, with the balance after it. */
export function accountBook(doc: Doc, account: string, from: string, to: string): AccountBook {
  const on = matcher(account);
  let balance = doc.opening.filter((o) => on(o.account)).reduce((s, o) => s + o.debit - o.credit, 0);
  const all = ordered(doc, to);
  for (const e of all) {
    if (e.date >= from) break;
    if (on(e.debit)) balance += e.amount;
    if (on(e.credit)) balance -= e.amount;
  }
  const opening = balance;
  let dr = 0;
  let cr = 0;
  const rows: BookRow[] = [];
  for (const e of all) {
    if (e.date < from) continue;
    const d = on(e.debit);
    const c = on(e.credit);
    if (!d && !c) continue;
    if (d) {
      dr += e.amount;
      balance += e.amount;
    }
    if (c) {
      cr += e.amount;
      balance -= e.amount;
    }
    rows.push({ n: rows.length + 1, date: e.date, doc: e.doc ?? '', text: e.text, amount: e.amount, debit: e.debit, credit: e.credit, balance });
  }
  return { account: account.trim(), opening, dr, cr, closing: balance, rows };
}

export interface Chessboard {
  /** 4-digit accounts debited, and credited, in the period (sorted). */
  debits: string[];
  credits: string[];
  cell(debit: string, credit: string): number;
  rowTotal(debit: string): number;
  colTotal(credit: string): number;
  total: number;
  /** The table's total equals the summary statement's debit and credit turnover for the period. */
  matchesLedger: boolean;
  /** Entries on off-balance accounts (001–014…), which the table and the statement's totals leave out. */
  offBalance: number;
}

/** Schyotlar korrespondensiyasi (shaxmatka): turnover between 4-digit accounts in the period. */
export function chessboard(doc: Doc, from: string, to: string): Chessboard {
  const cells = new Map<string, number>();
  const rows = new Map<string, number>();
  const cols = new Map<string, number>();
  let total = 0;
  let offBalance = 0;
  for (const e of yearEntries(doc, to)) {
    if (e.date < from) continue;
    if (isOffBalance(e.debit) || isOffBalance(e.credit)) {
      offBalance += e.amount;
      continue;
    }
    const d = synthetic(e.debit);
    const c = synthetic(e.credit);
    cells.set(`${d}|${c}`, (cells.get(`${d}|${c}`) ?? 0) + e.amount);
    rows.set(d, (rows.get(d) ?? 0) + e.amount);
    cols.set(c, (cols.get(c) ?? 0) + e.amount);
    total += e.amount;
  }
  // an entry pairing a balance account with an off-balance one shows up here as a difference
  const tb = trialBalanceFor(doc, from, to).totals;
  return {
    debits: [...rows.keys()].sort(),
    credits: [...cols.keys()].sort(),
    cell: (d, c) => cells.get(`${d}|${c}`) ?? 0,
    rowTotal: (d) => rows.get(d) ?? 0,
    colTotal: (c) => cols.get(c) ?? 0,
    total,
    matchesLedger: tb.dr === total && tb.cr === total,
    offBalance,
  };
}

export interface MonthRow {
  month: number;
  /** Debit of the account by the credited account, for the accounts that have a column of their own. */
  byCorr: Record<string, number>;
  /** Debit from every other account. */
  other: number;
  dr: number;
  cr: number;
  /** Net balance at the end of the month. */
  closing: number;
}

export interface MonthlySummary {
  account: string;
  opening: number;
  /** Accounts with a column of their own: the three largest sources of the account's debit over the year. */
  corr: string[];
  months: MonthRow[];
  totals: { byCorr: Record<string, number>; other: number; dr: number; cr: number };
}

/** One account month by month over the whole year: debit by source account, credit, balance. */
export function monthlySummary(doc: Doc, account: string): MonthlySummary {
  const on = matcher(account);
  const opening = doc.opening.filter((o) => on(o.account)).reduce((s, o) => s + o.debit - o.credit, 0);
  const entries = yearEntries(doc);
  const bySource = new Map<string, number>();
  for (const e of entries) if (on(e.debit) && !on(e.credit)) bySource.set(synthetic(e.credit), (bySource.get(synthetic(e.credit)) ?? 0) + e.amount);
  const corr = [...bySource.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([c]) => c)
    .sort();
  const zero = () => Object.fromEntries(corr.map((c) => [c, 0])) as Record<string, number>;
  const months: MonthRow[] = [];
  const totals = { byCorr: zero(), other: 0, dr: 0, cr: 0 };
  let balance = opening;
  for (let m = 1; m <= 12; m++) {
    const ym = `${doc.year}-${String(m).padStart(2, '0')}`;
    const row: MonthRow = { month: m, byCorr: zero(), other: 0, dr: 0, cr: 0, closing: 0 };
    for (const e of entries) {
      if (!e.date.startsWith(ym)) continue;
      const d = on(e.debit);
      const c = on(e.credit);
      if (d) {
        row.dr += e.amount;
        const src = synthetic(e.credit);
        if (!c && corr.includes(src)) row.byCorr[src] += e.amount;
        else row.other += e.amount;
      }
      if (c) row.cr += e.amount;
    }
    balance += row.dr - row.cr;
    row.closing = balance;
    for (const k of corr) totals.byCorr[k] += row.byCorr[k];
    totals.other += row.other;
    totals.dr += row.dr;
    totals.cr += row.cr;
    months.push(row);
  }
  return { account: account.trim(), opening, corr, months, totals };
}

/** The summary statement's three checks: debit and credit totals agree at the start, in turnover and at the end. */
export function statementChecks(tb: TrialBalance): { opening: boolean; turnover: boolean; closing: boolean } {
  const t = tb.totals;
  return { opening: t.openDr === t.openCr, turnover: t.dr === t.cr, closing: t.closeDr === t.closeCr };
}

// ---- register options, shared by the pages and the Excel export (no ExcelJS here) ----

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

export function periodSel(o: RegisterOpts): PeriodSel {
  return o.month ? { kind: 'month', month: o.month } : { kind: 'quarter', quarter: o.quarter ?? 4 };
}

/** "2026 yil yanvar oyi uchun", "2026 yil, 9 oy". */
export function periodLabel(year: number, o: RegisterOpts): string {
  if (o.month) return `${year} yil ${MONTH_NAMES[o.month - 1].toLowerCase()} oyi uchun`;
  return `${year} yil, ${QUARTER_NAME[o.quarter ?? 4]}`;
}
