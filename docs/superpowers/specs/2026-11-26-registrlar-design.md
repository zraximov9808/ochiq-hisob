# Excel kabi jurnal va hisob registrlari — dizayn

Sana: 2026-11-26. Manba: foydalanuvchi yuborgan 5 ta namuna (Excel’dagi “Namuna Savdo” sinov varianti).

## Maqsad

Sayt buxgalter Excel’da yuritadigan registrlarni o‘sha ko‘rinishda ko‘rsatsin va provodka Excel’dagidek jadvalga to‘g‘ridan-to‘g‘ri yozilsin:

1. **Moliyaviy-xo‘jalik operatsiyalarini qayd etish jurnali** — T/r, Sana, Boshlang‘ich hisob hujjatining nomi va raqami, Operatsiyaning mazmuni, Summa, Debet, Kredit; ustun raqamlari qatori (1–7); sarlavha: korxona, jurnal nomi, davr (“2026 yil yanvar oyi uchun”).
2. **Hisobga olish kitobi** (bitta schyot bo‘yicha) — schyot va davr tanlanadi; har operatsiya: T/r, sana, hujjat, mazmun, summa, korrespondensiya (debet/kredit), qoldiq (debet/kredit) har qatordan keyin; tepada “Jami aylanma” va “Oy (davr) boshiga qoldiq”.
3. **Schyotlar korrespondensiyasi (shaxmatka)** — qatorlar: debetlanadigan schyotlar, ustunlar: kreditlanadigan schyotlar; “debet bo‘yicha” va “kredit bo‘yicha” jamilar; “✓ Balans aylanmasiga teng” tekshiruvi.
4. **Schyotning oylar bo‘yicha jamlanmasi** — tanlangan schyot (masalan 5110): yil boshiga qoldiq, har oy: debetiga asosiy korrespondent schyotlar (masalan 4010) va “boshqa schyotlar”, debet jami, kredit jami, oy oxiriga qoldiq; “Jami” qatori.
5. **Jamlanma qaydnoma** (hozirgi Aylanma-saldo o‘rniga) — schyot raqami va nomi; hisobot boshiga qoldiq, jami aylanma, hisobot oxiriga qoldiq (debet/kredit); “JAMI” qatori tepada; “✓ boshlang‘ich teng / ✓ aylanma teng / ✓ oxirgi qoldiq teng”; imzo bloki (Rahbar, Buxgalter — imzo, F.I.O.).

Har bir registr Excel’ga xuddi shu ko‘rinishda yuklab olinadi.

## Qabul qilingan qarorlar

- **Kiritish — Excel kabi jadval** (foydalanuvchi tanladi): jurnal jadvalining oxirida bo‘sh qator; Tab/Enter katakdan katakka, Enter oxirgi katakda — qator saqlanadi va yangi bo‘sh qator ochiladi; istalgan katak joyida tahrirlanadi (Esc — bekor). Debet/kredit kataklarida schyotlar ro‘yxatidan tanlash, noto‘g‘ri katak qizil. Qator to‘liq (sana, debet, kredit, summa) bo‘lgandagina jurnalga tushadi. Hozirgi tepadagi forma olib tashlanadi; qidiruv, manba filtri, tanlab o‘chirish, takroriy provodkalar qoladi. Foyda solig‘i satri ustuni yashirin, “Soliq ustuni” tugmasi bilan ochiladi.
- **Yangi maydon** `Entry.doc` — boshlang‘ich hujjat nomi va raqami (ixtiyoriy). Avto-provodkalar to‘ldiradi: bank — “Bank ko‘chirmasi” (+ to‘lov topshiriqnomasi raqami bo‘lsa “T/t №…”), faktura — “ESF №…”, GTD — “GTD №…”, oy yakuni — “Hisob-kitob”. Exceldan importda “Hujjat” ustuni o‘qiladi. Eski fayllar o‘zgarishsiz ochiladi.
- **Davr**: registrlarda oy (yanvar…dekabr) yoki mavjud chorak/yil tanlovi. Jurnal va kitob tanlangan oy yoki davr bo‘yicha; shaxmatka, qaydnoma — davr bo‘yicha (o‘sib boruvchi); oylik jamlanma — butun yil.
- **Birlik**: jurnal so‘mda (rasmdagidek tiyin bilan); qolgan registrlar yuqoridagi “ming so‘m / so‘m” tanloviga bo‘ysunadi.
- **Ko‘rinish**: barcha registrlar uchun bitta uslub — to‘q ko‘k sarlavha (oq yozuv), och ko‘k ustun raqamlari qatori, kiritiladigan kataklar och sariq, chiziqli katakchalar, markazdagi to‘q ko‘k sarlavha bloki; Lotin/Kirill tugmasi ishlaydi.
- **Joylashuv**: “Provodkalar jurnali” sahifasining o‘zi rasmdagi jurnal ko‘rinishida va Excel kabi kiritish jadvali (oy tanlovi, Excel’ga yuklash shu yerda). “Hisobotlar” guruhida yangi “Registrlar” sahifasi — yorliqlar: Hisob kitobi, Shaxmatka, Oylik jamlanma, Jamlanma qaydnoma. “Aylanma-saldo” menyusi “Jamlanma qaydnoma”ga aylanadi (alohida jurnal nusxasi yo‘q — takror bo‘lardi; quruvchi qarori).
- **Hisob**: schyotlar 4 xonali asos bo‘yicha (shaxmatka va qaydnoma); qaydnomada subschyotlarni ko‘rsatish tugmasi qoladi. Yopish provodkalari (99xx) davr aylanmasida ko‘rinadi (rasmdagi 9910 kabi).

## Yondashuvlar

1. **Tanlangan**: jurnal — inline tahrirlanadigan jadval komponenti (o‘z input kataklari, klaviatura navigatsiyasi); registrlar — sof hisob funksiyalari (`src/engine/registers.ts`) + bitta `RegisterTable` uslubi; Excel — `src/excel/registerWorkbook.ts`.
2. Tashqi “data grid” kutubxonasi (AG Grid va h.k.) — og‘ir, server yo‘q ilova hajmini oshiradi, Kirill/o‘zbekcha formatlash bilan qo‘shimcha ish; rad etildi.
3. Faqat ko‘rinishni o‘zgartirish (forma qoladi) — foydalanuvchi Excel kabi kiritishni tanladi; rad etildi.

## Chegaralar

- Ma’lumot faqat brauzerda; mijoz ma’lumotlari git’ga tushmaydi. Namunadagi raqamlar faqat testda, uydirma korxona bilan.
- Mavjud provodkalar, avto-provodkalar, undo/redo, korxonalar, shakllar o‘zgarmaydi.
- Kirish jadvali 2 000+ provodkada ham sekinlashmasligi kerak (ko‘rsatiladigan qatorlar cheklovi saqlanadi).

## Muvaffaqiyat

- Namuna (19 ta yanvar provodkasi) kiritilganda jurnal, 5110 kitobi, shaxmatka, 5110 oylik jamlanmasi va qaydnoma rasmdagi raqamlarni beradi (boshlang‘ich qoldiqlar bilan), barcha ✓ tekshiruvlar yashil.
- Har registr Excel’ga xuddi shu tartibda chiqadi.

## Quruvchi qarorlari (tekshiruvdan)

- Oylik jamlanmada alohida ustunli korrespondent schyotlar — yil davomida summasi eng katta 3 tasi, qolgani “Boshqa schyotlar”.
- Bank provodkasining hujjati — ko‘chirmada to‘lov topshiriqnomasi raqami bo‘lsa “T/t №…”, bo‘lmasa “Bank ko‘chirmasi”.

## Quruvchiga qoldirilganlar

Ranglarning aniq kodlari, ustun kengliklari, tugmalar joyi, katak navigatsiyasining mayda qoidalari (masalan, Shift+Tab orqaga).
