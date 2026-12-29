// Economy V2.1 · interface (P2, 2026-12-17), Turkish: the business year in the Bank sheet, the estate table's two parts,
// realised and estimated payments. tests/econ-v21-ui.test.ts checks every entry for both languages and equal numbers.
export const TR_V21: Record<string, string> = {
  // estate table: what the heir takes over and what was already theirs
  'What you take over': 'Devraldıkların',
  'What you take over, after its debts': 'Devraldıkların, borçları düşülünce',
  "The heir's own savings (from before)": 'Varisin kendi birikimi (önceden)',
  "The heir's own debts (from before)": 'Varisin kendi borcu (önceden)',
  // a mortgage that is not on offer: the reason is in the card's text
  'No bank offer': 'Banka teklifi yok',
  // the business's last books on the Bank sheet
  'Your business in {year}': '{year} yılında işletmen',
  '{name} · books of {year}': '{name} · {year} hesabı',
  'The whole business; your family owns {p}.': 'İşletmenin tamamı; ailenin payı {p}.',
  'Turnover (sales)': 'Ciro (satışlar)',
  Costs: 'Gider',
  'Materials {m}, rent {r}, staff {w}, other {o}, interest and tax {i}': 'Malzeme {m}, kira {r}, personel {w}, diğer {o}, faiz ve vergi {i}',
  Profit: 'Kâr',
  Loss: 'Zarar',
  'Paid home to the household': 'Eve giren (haneye ödenen)',
  'Your wage {w}, payout {p}': 'Ücretin {w}, dağıtım {p}',
  'Paid to the partner': 'Ortağa ödenen',
  'Paid back to families who lent': 'Borç veren ailelere ödenen',
  'Bank loan repaid': 'Ödenen banka kredisi (anapara)',
  'Till at the end of {year}': '{year} sonunda kasa',
  'The business’s own money: not in your bank account': 'İşletmenin kendi parası: banka hesabında değil',
  'Business debts now': 'İşletmenin bugünkü borcu',
  'Estimate, not booked': 'Tahmin, gerçekleşmedi',
  'An ordinary year at today’s prices': 'Bugünkü fiyatlarla olağan bir yıl',
  'A bad year (half the customers)': 'Kötü bir yıl (müşterinin yarısı)',
  // a family loan: what was paid back, apart from the planned instalment
  'Paid back so far: {amount}': 'Şimdiye kadar geri ödenen: {amount}',
  'last paid in {year}': 'son ödeme {year}',
  'only part paid in {year}': '{year} yılında yalnız bir kısmı ödendi',
  'nothing paid in {year}': '{year} yılında ödeme yapılmadı',
  'Planned, on extended terms: {amount} a year from wages': 'Plan, uzatılmış vade: maaştan yılda {amount}',
  'Planned instalment: up to {amount} a year, when the shop can pay': 'Planlanan taksit: dükkân ödeyebildikçe yılda en çok {amount}',
};
