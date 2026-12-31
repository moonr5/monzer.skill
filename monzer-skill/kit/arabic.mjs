// Arabic input: digits, amounts, search. Runs on the client and the server.
const HIDDEN = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u061C]/g;
export const stripHidden = (s) => s.replace(HIDDEN, '');
export const latinDigits = (s) => s
  .replace(/[\u0660-\u0669]/g, (c) => c.charCodeAt(0) - 0x660)
  .replace(/[\u06F0-\u06F9]/g, (c) => c.charCodeAt(0) - 0x6F0)
  .replace(/[\uFF10-\uFF19]/g, (c) => c.charCodeAt(0) - 0xFF10);

// A key for matching only. Always store and show the text as it was typed.
export const searchKey = (s) => latinDigits(stripHidden(String(s).normalize('NFKC')))
  .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u0640]/g, '') // vowel marks, tatweel
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
export const matches = (text, query) => { const k = searchKey(text); return searchKey(query).split(' ').every((w) => k.includes(w)); };

const WORDS = ['ريال سعودي', 'درهم إماراتي', 'ريالات', 'ريال', 'درهم', 'دينار', 'دراهم', 'ر.س.', 'ر.س', 'د.إ.', 'د.إ', 'د.ك.', 'د.ك', 'ر.ق.', 'ر.ق', 'د.ب.', 'د.ب', 'ر.ع.', 'ر.ع',
  'SAR', 'AED', 'KWD', 'QAR', 'BHD', 'OMR', 'USD', 'EUR', 'GBP', 'EGP', 'JOD', 'S.R.', 'SR', 'Dhs', 'Dh', '\u20C1', '$', '€', '£'].sort((a, b) => b.length - a.length);
// What a person typed or pasted, as a number, or null. Two possible readings give null, never a guess.
export function parseAmount(input) {
  if (typeof input !== 'string') return null;
  let s = latinDigits(stripHidden(input)).replace(/[\u00A0\u202F\u2009]/g, ' ').replace(/\u2212/g, '-').replace(/٬/g, ',').trim();
  const arabicPoint = s.includes('٫');
  let negative = false;
  const sign = () => {
    if (/^\(.*\)$/.test(s)) { if (negative) return false; negative = true; s = s.slice(1, -1).trim(); }
    if (/^-|-$/.test(s)) { if (negative) return false; negative = true; s = s.replace(/^-\s*|\s*-$/, ''); }
    return true;
  };
  if (!sign()) return null;
  const low = s.toLowerCase(), word = WORDS.find((w) => low.startsWith(w.toLowerCase()) || low.endsWith(w.toLowerCase()));
  if (word) {
    s = (low.startsWith(word.toLowerCase()) ? s.slice(word.length) : s.slice(0, -word.length)).trim();
    if (!sign()) return null;
  }
  if (arabicPoint) { if (s.includes('.')) return null; s = s.replace('٫', '.'); }
  if (/^\d{1,3}( \d{3})+(\.\d+)?$/.test(s)) s = s.replace(/ /g, '');
  if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(s)) return null; // refuses 1.2.3, 12,34, 1.234,50, .500
  const n = Number(s.replace(/,/g, ''));
  return negative && n ? -n : n;
}
