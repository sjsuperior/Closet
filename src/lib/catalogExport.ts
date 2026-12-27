import {
  CATEGORIES,
  COLORS,
  FORMALITIES,
  OCCASIONS,
  SEASONS,
  generateId,
  type ClothingCategory,
  type ClothingItem,
  type Formality,
  type Occasion,
  type Season,
  type WardrobeState,
} from '../types/wardrobe';

const CSV_HEADERS = [
  'ID',
  'Name',
  'Category',
  'Color',
  'Size',
  'Pattern',
  'Material',
  'Style',
  'Seasons',
  'Occasions',
  'Formality',
  'Brand',
  'Notes',
  'Favorite',
  'Has Photo',
  'Date Added',
] as const;

function sanitizeCsvFormula(value: string): string {
  // Prevent spreadsheet apps (Excel/Sheets) from treating user text as executable formulas
  if (/^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

function escapeCsvCell(raw: string | undefined | null): string {
  const str = sanitizeCsvFormula(String(raw ?? ''));
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Exports all clothing items as a clean Excel / Google Sheets compatible CSV.
 * Intentionally omits raw image data URLs so cells stay readable in spreadsheets;
 * use Full Backup (.json) or Photo Lookbook (.html) to archive embedded photos.
 */
export function exportClosetCsv(items: ClothingItem[]): void {
  const rows: string[] = [CSV_HEADERS.map((h) => escapeCsvCell(h)).join(',')];

  for (const item of items) {
    const row = [
      item.id,
      item.name,
      item.category,
      item.color,
      item.size || '',
      item.pattern,
      item.material,
      item.style,
      item.seasons.join('; '),
      item.occasions.join('; '),
      item.formality,
      item.brand,
      item.notes || '',
      item.favorite ? 'Yes' : 'No',
      item.imageUrl ? 'Yes' : 'No',
      item.createdAt ? item.createdAt.slice(0, 10) : '',
    ];
    rows.push(row.map(escapeCsvCell).join(','));
  }

  // UTF-8 BOM ensures Excel opens special characters cleanly on Windows & macOS
  const csvContent = '\uFEFF' + rows.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerDownload(blob, `my-virtual-closet-catalog-${dateStamp}.csv`);
}

/** RFC-4180 compliant CSV parser supporting quotes, escaped quotes, and multiline cells. */
function parseCsvRows(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

function unescapeFormulaPrefix(val: string): string {
  return val.replace(/^'([=+\-@\t\r])/, '$1').trim();
}

function splitMultiValue(raw: string): string[] {
  if (!raw.trim()) return [];
  return raw
    .split(/[;|,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function matchEnumCaseInsensitive<T extends string>(
  raw: string,
  allowed: readonly T[],
  fallback: T
): T {
  const lower = raw.trim().toLowerCase();
  const found = allowed.find((a) => a.toLowerCase() === lower);
  return found ?? fallback;
}

export interface CsvImportPreview {
  items: ClothingItem[];
  updatedCount: number;
  addedCount: number;
  skippedRows: number;
}

/**
 * Parses an Excel/Google Sheets CSV and merges rows into existingItems:
 * - Matching ID updates text fields while preserving saved photos and timestamps.
 * - Unmatched or blank ID adds a new clothing item (ready for a photo anytime).
 */
export function parseClosetCsv(csvText: string, existingItems: ClothingItem[]): CsvImportPreview {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error('The CSV file needs a header row and at least one clothing item row.');
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const indexOf = (aliases: string[]): number =>
    headers.findIndex((h) => aliases.includes(h));

  const idxId = indexOf(['id', 'item id']);
  const idxName = indexOf(['name', 'item name', 'item', 'title', 'description']);
  const idxCategory = indexOf(['category', 'type']);
  const idxColor = indexOf(['color', 'colour', 'primary color']);
  const idxSize = indexOf(['size', 'fit / size', 'fit']);
  const idxPattern = indexOf(['pattern']);
  const idxMaterial = indexOf(['material', 'fabric']);
  const idxStyle = indexOf(['style']);
  const idxSeasons = indexOf(['seasons', 'season']);
  const idxOccasions = indexOf(['occasions', 'occasion']);
  const idxFormality = indexOf(['formality']);
  const idxBrand = indexOf(['brand', 'store']);
  const idxNotes = indexOf(['notes', 'note', 'care notes', 'comments']);
  const idxFavorite = indexOf(['favorite', 'favourite', 'starred']);

  if (idxName === -1) {
    throw new Error('Could not find a "Name" column in this spreadsheet.');
  }

  const getCell = (r: string[], idx: number): string =>
    idx >= 0 && idx < r.length ? unescapeFormulaPrefix(r[idx] ?? '') : '';

  const byId = new Map<string, ClothingItem>(existingItems.map((item) => [item.id, item]));
  let updatedCount = 0;
  let addedCount = 0;
  let skippedRows = 0;

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const name = getCell(r, idxName);
    if (!name) {
      skippedRows++;
      continue;
    }

    const rowId = getCell(r, idxId);
    const existing = rowId ? byId.get(rowId) : undefined;

    const rawCategory = getCell(r, idxCategory);
    const category: ClothingCategory = rawCategory
      ? matchEnumCaseInsensitive(rawCategory, CATEGORIES, existing?.category ?? 'Tops')
      : existing?.category ?? 'Tops';

    const rawColor = getCell(r, idxColor);
    const color = rawColor
      ? matchEnumCaseInsensitive(rawColor, COLORS, existing?.color ?? 'Black')
      : existing?.color ?? 'Black';

    const rawFormality = getCell(r, idxFormality);
    const formality: Formality = rawFormality
      ? matchEnumCaseInsensitive(rawFormality, FORMALITIES, existing?.formality ?? 'Casual')
      : existing?.formality ?? 'Casual';

    const rawSeasons = idxSeasons >= 0 ? splitMultiValue(getCell(r, idxSeasons)) : [];
    const parsedSeasons: Season[] = rawSeasons
      .map((s) => SEASONS.find((valid) => valid.toLowerCase() === s.toLowerCase()))
      .filter((s): s is Season => Boolean(s));
    const seasons: Season[] =
      parsedSeasons.length > 0 ? Array.from(new Set(parsedSeasons)) : existing?.seasons ?? ['Spring', 'Fall'];

    const rawOccasions = idxOccasions >= 0 ? splitMultiValue(getCell(r, idxOccasions)) : [];
    const parsedOccasions: Occasion[] = rawOccasions
      .map((o) => OCCASIONS.find((valid) => valid.toLowerCase() === o.toLowerCase()))
      .filter((o): o is Occasion => Boolean(o));
    const occasions: Occasion[] =
      parsedOccasions.length > 0 ? Array.from(new Set(parsedOccasions)) : existing?.occasions ?? ['Casual'];

    const rawFav = idxFavorite >= 0 ? getCell(r, idxFavorite).toLowerCase() : '';
    const favorite =
      idxFavorite >= 0 && rawFav
        ? ['yes', 'true', '1', 'y', 'favorite'].includes(rawFav)
        : existing?.favorite ?? false;

    const sizeVal = idxSize >= 0 ? getCell(r, idxSize) : existing?.size ?? '';
    const brandVal = idxBrand >= 0 ? getCell(r, idxBrand) : existing?.brand ?? '';
    const notesVal = idxNotes >= 0 ? getCell(r, idxNotes) : existing?.notes ?? '';
    const patternVal = idxPattern >= 0 ? getCell(r, idxPattern) : existing?.pattern ?? 'Solid';
    const materialVal = idxMaterial >= 0 ? getCell(r, idxMaterial) : existing?.material ?? 'Unknown';
    const styleVal = idxStyle >= 0 ? getCell(r, idxStyle) : existing?.style ?? 'Minimalist';

    if (existing) {
      byId.set(existing.id, {
        ...existing,
        name,
        category,
        color,
        size: sizeVal || undefined,
        pattern: patternVal || existing.pattern || 'Solid',
        material: materialVal || existing.material || 'Unknown',
        style: styleVal || existing.style || 'Minimalist',
        seasons,
        occasions,
        formality,
        brand: brandVal,
        notes: notesVal || undefined,
        favorite,
      });
      updatedCount++;
    } else {
      const id = rowId || generateId('item');
      byId.set(id, {
        id,
        name,
        category,
        color,
        size: sizeVal || undefined,
        pattern: patternVal || 'Solid',
        material: materialVal || 'Unknown',
        style: styleVal || 'Minimalist',
        seasons,
        occasions,
        formality,
        brand: brandVal,
        notes: notesVal || undefined,
        imageUrl: '',
        favorite,
        isSample: false,
        createdAt: new Date().toISOString(),
      });
      addedCount++;
    }
  }

  return {
    items: Array.from(byId.values()),
    updatedCount,
    addedCount,
    skippedRows,
  };
}

function escapeHtml(raw: string | undefined | null): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeImageSrc(src: string): boolean {
  if (!src) return false;
  return (
    src.startsWith('data:image/') ||
    src.startsWith('https://') ||
    src.startsWith('http://') ||
    src.startsWith('/') ||
    src.startsWith('./')
  );
}

/**
 * Exports a self-contained visual wardrobe lookbook (.html) with embedded photos,
 * sizes, colors, brands, and notes. Opens in any browser, saves as PDF via Print,
 * and opens cleanly inside Microsoft Word.
 */
export function exportPrintableLookbookHtml(state: WardrobeState): void {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const itemsHtml = state.items
    .map((item) => {
      const imgBlock = isSafeImageSrc(item.imageUrl)
        ? `<img src="${escapeHtml(item.imageUrl)}" alt="${escapeHtml(item.name)}" />`
        : `<div class="no-photo">No photo yet</div>`;

      const details: string[] = [
        `<strong>Category:</strong> ${escapeHtml(item.category)}`,
        `<strong>Color:</strong> ${escapeHtml(item.color)}`,
      ];
      if (item.size) details.push(`<strong>Size:</strong> ${escapeHtml(item.size)}`);
      if (item.brand) details.push(`<strong>Brand:</strong> ${escapeHtml(item.brand)}`);
      if (item.pattern) details.push(`<strong>Pattern:</strong> ${escapeHtml(item.pattern)}`);
      if (item.material) details.push(`<strong>Material:</strong> ${escapeHtml(item.material)}`);
      details.push(`<strong>Style:</strong> ${escapeHtml(item.style)} · ${escapeHtml(item.formality)}`);
      details.push(`<strong>Seasons:</strong> ${escapeHtml(item.seasons.join(', '))}`);
      details.push(`<strong>Occasions:</strong> ${escapeHtml(item.occasions.join(', '))}`);

      return `<article class="card">
  <div class="photo">${imgBlock}</div>
  <div class="info">
    <h2>${escapeHtml(item.name)}${item.favorite ? ' ★' : ''}</h2>
    <p class="meta">${details.join('<br/>')}</p>
    ${item.notes ? `<p class="notes"><strong>Notes:</strong> ${escapeHtml(item.notes)}</p>` : ''}
  </div>
</article>`;
    })
    .join('\n');

  const doc = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>My Virtual Closet — Wardrobe Lookbook (${escapeHtml(dateStamp)})</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #F8F8F7; color: #141413; margin: 0; padding: 32px 24px; }
  .wrap { max-width: 960px; margin: 0 auto; }
  header { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 12px; border-bottom: 1px solid #E5E5E2; padding-bottom: 16px; margin-bottom: 24px; }
  h1 { font-family: Georgia, "Times New Roman", serif; font-size: 32px; font-weight: 500; margin: 0; }
  .sub { color: #5C5C58; font-size: 13px; margin: 4px 0 0; }
  .print-btn { background: #141413; color: #fff; border: 0; border-radius: 8px; padding: 9px 16px; font-size: 13px; cursor: pointer; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 18px; }
  .card { background: #fff; border: 1px solid #E5E5E2; border-radius: 12px; overflow: hidden; break-inside: avoid; page-break-inside: avoid; }
  .photo { background: #F0F0EE; aspect-ratio: 3 / 4; overflow: hidden; display: flex; align-items: center; justify-content: center; }
  .photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .no-photo { color: #757570; font-size: 12px; }
  .info { padding: 14px 16px; }
  h2 { font-family: Georgia, "Times New Roman", serif; font-size: 20px; font-weight: 500; margin: 0 0 8px; }
  .meta { font-size: 12.5px; line-height: 1.55; color: #4A4A46; margin: 0; }
  .notes { font-size: 12.5px; line-height: 1.5; color: #141413; margin: 10px 0 0; padding-top: 8px; border-top: 1px solid #EFEFEC; }
  @media print {
    body { background: #fff; padding: 0; }
    .print-btn { display: none; }
    .grid { grid-template-columns: repeat(2, 1fr); gap: 14px; }
  }
</style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <h1>My Virtual Closet</h1>
        <p class="sub">Exported ${escapeHtml(dateStamp)} · ${state.items.length} item${state.items.length === 1 ? '' : 's'} · ${state.outfits.length} saved outfit${state.outfits.length === 1 ? '' : 's'}</p>
      </div>
      <button class="print-btn" onclick="window.print()">Print / Save as PDF</button>
    </header>
    <div class="grid">
      ${itemsHtml}
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([doc], { type: 'text/html;charset=utf-8;' });
  triggerDownload(blob, `my-virtual-closet-lookbook-${dateStamp}.html`);
}
