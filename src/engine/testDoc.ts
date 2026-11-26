import type { Doc, Entry, Opening } from './types';
import { emptyDoc } from './types';

const M = 100_000_000; // 1 million so‘m in tiyin

let seq = 0;
export function entry(date: string, debit: string, credit: string, millions: number, text = ''): Entry {
  return { id: `t${++seq}`, date, text, debit, credit, amount: Math.round(millions * M) };
}

export function open(account: string, debitMillions: number, creditMillions = 0): Opening {
  return { account, debit: Math.round(debitMillions * M), credit: Math.round(creditMillions * M) };
}

/** Opening balances of the reference example: 260M = 260M. */
export function referenceDoc(entries: Entry[] = []): Doc {
  return {
    ...emptyDoc(2026),
    opening: [
      open('0130', 50), open('0230', 0, 10), open('2910', 150), open('5110', 60),
      open('6010', 0, 40), open('8330', 0, 100), open('8720', 0, 110),
    ],
    entries,
  };
}

export { M };

/** Thousands of so'm in tiyin. */
export const K = 100_000;
let kn = 0;
/** An entry in thousands of so'm with its source document. */
export const kEntry = (date: string, doc: string, text: string, amount: number, debit: string, credit: string): Entry => ({ id: `k${++kn}`, date, doc, text, debit, credit, amount: Math.round(amount * K) });

/** The January sample ("Namuna Savdo", test variant): opening balances and the 19 journal entries. */
export function januarySample(): Doc {
  const d = emptyDoc(2026);
  const open = (account: string, v: number) => ({ account, debit: v > 0 ? v * K : 0, credit: v < 0 ? -v * K : 0 });
  d.opening = [open('0130', 120_000), open('0230', -30_000), open('2910', 80_000), open('4010', 25_000), open('5010', 2_000), open('5110', 45_000), open('6010', -40_000), open('6412', -5_000), open('6710', -12_000), open('8330', -100_000), open('8720', -85_000)];
  d.entries = [
    kEntry('2026-01-03', 'T/t №101', 'Mol yetkazib beruvchiga to‘lov', 40_000, '6010', '5110'),
    kEntry('2026-01-05', 'ESF №111', 'Tovar keldi', 60_000, '2910', '6010'),
    kEntry('2026-01-05', 'ESF №111', 'Tovar bo‘yicha QQS', 7_200, '4412', '6010'),
    kEntry('2026-01-08', 'Bank ko‘chirmasi', 'Xaridordan tushum', 25_000, '5110', '4010'),
    kEntry('2026-01-12', 'ESF №121', 'Tovar sotildi', 80_000, '4010', '9020'),
    kEntry('2026-01-12', 'ESF №121', 'Sotilgan tovar QQS', 9_600, '4010', '6412'),
    kEntry('2026-01-12', 'Hisobot', 'Sotilgan tovar tannarxi', 55_000, '9120', '2910'),
    kEntry('2026-01-15', 'Chek', 'Naqd pul olindi', 1_000, '5010', '5110'),
    kEntry('2026-01-18', 'Avans hisoboti', 'Xo‘jalik xarajatlari', 800, '9430', '5010'),
    kEntry('2026-01-25', 'Vedomost', 'Ish haqi hisoblandi', 15_000, '9420', '6710'),
    kEntry('2026-01-25', 'Vedomost', 'JShDS ushlandi 12%', 1_800, '6710', '6411'),
    kEntry('2026-01-25', 'Vedomost', 'Ijtimoiy soliq 12%', 1_800, '9420', '6521'),
    kEntry('2026-01-26', 'T/t', 'Ish haqi to‘landi', 12_000, '6710', '5110'),
    kEntry('2026-01-26', 'T/t', 'JShDS to‘landi', 1_800, '6411', '5110'),
    kEntry('2026-01-26', 'T/t', 'Ijtimoiy soliq to‘landi', 1_800, '6521', '5110'),
    kEntry('2026-01-27', 'Hisob-kitob', 'Kirim QQSi hisobga olindi', 7_200, '6412', '4412'),
    kEntry('2026-01-27', 'T/t', 'QQS to‘landi', 7_400, '6412', '5110'),
    kEntry('2026-01-28', 'Hisob-kitob', 'Asosiy vosita eskirishi (yanvar)', 1_000, '9420', '0230'),
    kEntry('2026-01-28', 'Bank ko‘chirmasi', 'Bank xizmati', 200, '9430', '5110'),
  ];
  return d;
}

