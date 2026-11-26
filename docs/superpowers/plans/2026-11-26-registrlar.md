# Excel kabi jurnal va hisob registrlari — reja

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Jurnalni Excel kabi kiritish jadvaliga aylantirish va to‘rtta registrni (hisob kitobi, shaxmatka, oylik jamlanma, jamlanma qaydnoma) namunadagi ko‘rinishda, Excel eksporti bilan qo‘shish.

**Architecture:** Hisob — sof funksiyalar `src/engine/registers.ts` (testlar bilan); ko‘rinish — umumiy `.register` uslubi va `src/ui/registers/*`; jurnal — inline tahrirlanadigan `JournalGrid`; Excel — `src/excel/registerWorkbook.ts`.

**Tech Stack:** Vite + React 18 + TypeScript, Vitest, ExcelJS, immer.

**Spec:** `docs/superpowers/specs/2026-11-26-registrlar-design.md`

## Global Constraints

- Pul — butun tiyin; birlik tanlovi: jurnal so‘mda, registrlar “ming so‘m / so‘m” tanloviga ko‘ra.
- Lotin asosiy, `t()` orqali Kirill; yangi matnlar o‘zbek lotinida.
- Mijoz ma’lumotlari git’ga tushmaydi (`samples/` ignor); har commit oldidan leak-check.
- Eski `.ohisob` fayllar o‘zgarishsiz ochiladi (`Entry.doc` ixtiyoriy).
- Push/deploy — faqat foydalanuvchi aniq ruxsati bilan.

## Review Focus

1. Katakda yarim kiritilgan qator (summa yo‘q) — jurnalga tushmaydi, boshqa qatorga o‘tganda yo‘qolmaydi (qoralama sifatida qoladi), xato katak qizil.
2. Kitobda subschyot (4010.01) tanlansa — faqat o‘sha subschyot; sintetik (4010) tanlansa — barcha subschyotlari.
3. Davr boshidagi qoldiq kredit tomonda bo‘lsa (6010) — kitob va oylik jamlanma qoldiqni kredit ustunida ko‘rsatadi.
4. Shaxmatkada provodka summasi jami jurnal summasiga teng (yopish provodkalari bilan); teng bo‘lmasa ✓ o‘rniga ogohlantirish.
5. 2 000+ provodkada jurnal jadvali sekinlashmaydi (ko‘rsatish chegarasi).

---

### Task 1: `Entry.doc` — boshlang‘ich hujjat

**Files:** Modify `src/engine/types.ts`, `src/auto/types.ts`, `src/auto/bankEntries.ts`, `src/auto/invoiceEntries.ts`, `src/auto/gtdEntries.ts`, `src/auto/monthEnd.ts`, `src/excel/parse.ts`, `src/excel/workbooks.ts`. Tests: `src/excel/excel.test.ts`, `src/auto/invoiceEntries.test.ts`.
**Produces:** `Entry.doc?: string`, `AutoDraft.doc?: string`.
- [ ] Failing tests: `'reads the source document column'` (sarlavha “Hujjat” → `doc`); `'invoice entries carry ESF number as their document'` (`doc === 'ESF №<docNo>'`).
- [ ] Implement: bank — `T/t №<docNo>` yoki `Bank ko‘chirmasi`; faktura — `ESF №…`; GTD — `GTD №…`; oy yakuni — `Hisob-kitob`; journal export “Hujjat” ustuni.
- [ ] PASS → commit `feat: source document on entries`.

### Task 2: Registrlar hisobi

**Files:** Create `src/engine/registers.ts`, `src/engine/registers.test.ts`.
**Produces:**
```ts
export type PeriodSel = { kind: 'month'; month: number } | { kind: 'quarter'; quarter: Quarter };
export function periodDates(year: number, p: PeriodSel): { from: string; to: string };
export function accountBook(doc: Doc, account: string, from: string, to: string): AccountBook;
export function chessboard(doc: Doc, from: string, to: string): Chessboard;
export function monthlySummary(doc: Doc, account: string): MonthlySummary;
export function statementChecks(tb: TrialBalance): { opening: boolean; turnover: boolean; closing: boolean };
```
- [ ] Failing tests on the January sample (opening: 0130 120 000, 0230 −30 000, 2910 80 000, 4010 25 000, 5010 2 000, 5110 45 000, 6010 −40 000, 6412 −5 000, 6710 −12 000, 8330 −100 000, 8720 −85 000 ming; 19 provodka rasmdagidek):
  `'5110 book: opening 45 000, January turnover 25 000 / 64 200, closing 5 800'`; `'running balance after each row'` (5 000; 30 000; 29 000; 17 000; 15 200; 13 400; 6 000; 5 800); `'chessboard cells and totals equal the journal'`; `'monthly summary of 5110: January 25 000 from 4010, credit 64 200, closing 5 800'`; `'subaccount book takes only that subaccount'`; `'credit balance shows on the credit side'` (6010).
- [ ] Implement → PASS → commit `feat: account book, chessboard and monthly summary`.

### Task 3: Excel kabi jurnal jadvali

**Files:** Create `src/ui/journal/JournalGrid.tsx`; Modify `src/ui/pages/JournalPage.tsx`, `src/styles.css`.
- Sarlavha bloki (korxona, “Moliyaviy-xo‘jalik operatsiyalarini qayd etish JURNALI”, davr), ustunlar T/r · Sana · Hujjat · Mazmun · Summa · Debet · Kredit, raqamlar qatori; tanlash katakchasi; “Soliq ustuni” tugmasi; oy tanlovi.
- Kataklar: matn/sana/schyot (datalist)/summa; Tab/Shift+Tab, Enter (pastga / oxirgi katakda saqlash), Esc; oxirgi bo‘sh qator — yangi provodka; noto‘g‘ri katak qizil; tahrir `editedEntry` orqali.
- [ ] Brauzerda: 19 ta namunaviy provodkani klaviatura bilan kiritish, joyida tuzatish, Ctrl+Z. Commit `feat: spreadsheet-style journal`.

### Task 4: “Registrlar” sahifasi

**Files:** Create `src/ui/registers/RegistersPage.tsx`; Modify `src/store/store.ts` (PageId `'registers'`), `src/ui/components/Shell.tsx`, `src/App.tsx`, `src/ui/pages/ReportPages.tsx` (Aylanma-saldo → Jamlanma qaydnoma ko‘rinishi), `src/styles.css`.
- Yorliqlar: Hisob kitobi (schyot + davr), Shaxmatka, Oylik jamlanma (schyot), Jamlanma qaydnoma (✓ tekshiruvlar, imzo bloki).
- [ ] Brauzerda namunaviy raqamlar bilan solishtirish. Commit `feat: registers page`.

### Task 5: Registrlarni Excel’ga

**Files:** Create `src/excel/registerWorkbook.ts`; Test `src/excel/excel.test.ts`.
**Produces:** `buildRegisterWorkbook(kind: 'journal'|'book'|'chess'|'monthly'|'statement', doc, opts, tr): Promise<ExcelJS.Workbook>`.
- [ ] Failing tests: `'journal sheet has the 7 numbered columns and the document column'`; `'statement sheet totals and checks'`.
- [ ] Implement (to‘q ko‘k sarlavha, raqamlar qatori, chegara, muzlatilgan sarlavha) → PASS → commit `feat(excel): registers in the sample layout`.

### Task 6: Yakuniy tekshiruv

- [ ] `npx vitest run`, `npx tsc --noEmit`, `npm run build`; brauzerda to‘liq oqim; README; leak-check; commit `docs: registers in README`.
