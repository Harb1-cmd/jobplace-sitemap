// JOBPLACE: генератор sitemap-vacancies.xml для GitHub Pages (sitemap.jobplace.net).
// Запуск: node generate-sitemap.mjs  (Node 18+). Нічого не встановлювати не треба.
// Дані: той самий публічний CSV аркуша Public, що читає сайт (внутрішніх колонок там немає).
// Для кожного непорожнього унікального slug пишемо https://www.jobplace.net/vakansiya?slug=<slug>.
// Якщо CSV не завантажився, порожній або містить занадто мало вакансій, файл НЕ перезаписується, скрипт завершується помилкою.
// lastmod не вказуємо: у CSV немає дати зміни, вигадувати її не можна.
// Секретів у цьому файлі немає й не повинно бути.

import { writeFileSync, existsSync } from 'node:fs';

const CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSSEkdlu4rl25dU4oLFe4hW5jTzc786Ie1uDhuIwL6-4_O5Wa28qhKj95MOUiwr331Pp1GId-tgXE1t/pub?gid=246167290&single=true&output=csv';
const SITE = 'https://www.jobplace.net';
const OUT = process.env.SITEMAP_OUT || 'sitemap-vacancies.xml';
const MIN_URLS = 20; // захист: якщо раптом знайдено менше, вважаємо, що CSV зламаний
const SLUG_OK = /^[a-z0-9][a-z0-9\-_]*$/i;

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else { inQuotes = false; }
      } else { cell += c; }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(cell); cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else {
      cell += c;
    }
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function xmlEscape(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

async function main() {
  const response = await fetch(CSV_URL, { headers: { 'cache-control': 'no-cache' } });
  if (!response.ok) throw new Error('CSV не завантажився: HTTP ' + response.status);
  const rows = parseCsv(await response.text());
  if (!rows.length) throw new Error('CSV порожній');

  const header = rows[0].map(h => h.trim().toLowerCase());
  const col = header.indexOf('slug');
  const titleCol = header.indexOf('title');
  if (col < 0) throw new Error('У CSV немає колонки slug');

  const seen = new Set();
  const slugs = [];
  const skipped = [];
  for (let i = 1; i < rows.length; i++) {
    const slug = String(rows[i][col] || '').trim();
    const title = titleCol >= 0 ? String(rows[i][titleCol] || '').trim() : 'x';
    if (!slug || !title) continue;
    if (seen.has(slug)) continue;
    seen.add(slug);
    if (!SLUG_OK.test(slug)) { skipped.push(slug); continue; } // кирилиця, пробіли тощо: у sitemap не потрапляють
    slugs.push(slug);
  }

  if (slugs.length < MIN_URLS) throw new Error('Підозріло мало вакансій: ' + slugs.length + '. Файл не змінено.');

  const urls = slugs.map(s => '  <url><loc>' + xmlEscape(SITE + '/vakansiya?slug=' + encodeURIComponent(s)) + '</loc></url>').join('\n');
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + urls + '\n</urlset>\n';
  writeFileSync(OUT, xml, 'utf8');

  console.log('Готово: ' + slugs.length + ' адрес у ' + OUT);
  if (skipped.length) console.log('Пропущено slug із недозволеними символами (виправити в MASTER): ' + skipped.join(', '));
  if (!existsSync(OUT)) throw new Error('Файл не створено');
}

main().catch(e => { console.error('ПОМИЛКА:', e.message); process.exit(1); });
