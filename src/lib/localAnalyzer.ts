import type {
  ClothingCategory,
  ClothingColor,
  ClothingPattern,
  Formality,
  Occasion,
  Season,
  StyleTag,
} from '../types/wardrobe';

export interface LocalAnalysisSuggestion {
  name: string;
  category: ClothingCategory;
  color: ClothingColor;
  pattern: ClothingPattern;
  material: string;
  style: StyleTag;
  seasons: Season[];
  occasions: Occasion[];
  formality: Formality;
}

const REFERENCE_COLORS: Array<{ name: ClothingColor; rgb: [number, number, number] }> = [
  { name: 'Black', rgb: [24, 24, 26] },
  { name: 'White', rgb: [248, 248, 246] },
  { name: 'Ivory', rgb: [238, 232, 215] },
  { name: 'Gray', rgb: [135, 136, 134] },
  { name: 'Beige', rgb: [204, 184, 155] },
  { name: 'Brown', rgb: [108, 74, 52] },
  { name: 'Navy', rgb: [28, 44, 72] },
  { name: 'Blue', rgb: [66, 108, 158] },
  { name: 'Green', rgb: [52, 108, 74] },
  { name: 'Olive', rgb: [104, 110, 68] },
  { name: 'Burgundy', rgb: [108, 38, 54] },
  { name: 'Red', rgb: [176, 48, 48] },
  { name: 'Pink', rgb: [216, 156, 174] },
  { name: 'Yellow', rgb: [224, 192, 88] },
  { name: 'Orange', rgb: [204, 110, 56] },
  { name: 'Purple', rgb: [104, 78, 132] },
];

function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr * 0.299 + dg * dg * 0.587 + db * db * 0.114;
}

function rgbToClosestName(rgb: [number, number, number]): ClothingColor {
  let best: ClothingColor = 'Gray';
  let bestDist = Infinity;
  for (const ref of REFERENCE_COLORS) {
    const d = colorDistance(rgb, ref.rgb);
    if (d < bestDist) {
      bestDist = d;
      best = ref.name;
    }
  }
  return best;
}

/**
 * Samples the central garment region of an uploaded photo directly in the browser
 * (zero server, zero API key) to estimate the item's dominant color while ignoring
 * outer background edges.
 */
export async function detectDominantColorFromDataUrl(dataUrl: string): Promise<ClothingColor> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => resolve('Black');
    img.onload = () => {
      try {
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('Black');
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);

        // Estimate background color from the four outer corners
        const corners = [
          ctx.getImageData(2, 2, 1, 1).data,
          ctx.getImageData(size - 3, 2, 1, 1).data,
          ctx.getImageData(2, size - 3, 1, 1).data,
          ctx.getImageData(size - 3, size - 3, 1, 1).data,
        ];
        const bgRgb: [number, number, number] = [
          corners.reduce((s, c) => s + c[0], 0) / 4,
          corners.reduce((s, c) => s + c[1], 0) / 4,
          corners.reduce((s, c) => s + c[2], 0) / 4,
        ];

        // Sample the center 60% of the photo and weight pixels that differ from background
        const start = Math.floor(size * 0.2);
        const end = Math.floor(size * 0.8);
        const region = ctx.getImageData(start, start, end - start, end - start).data;

        const bucketCounts = new Map<ClothingColor, number>();
        for (let i = 0; i < region.length; i += 4) {
          const r = region[i];
          const g = region[i + 1];
          const b = region[i + 2];
          const a = region[i + 3];
          if (a < 120) continue;

          const rgb: [number, number, number] = [r, g, b];
          const distFromBg = Math.sqrt(colorDistance(rgb, bgRgb));
          const weight = distFromBg > 28 ? 3 : 1;
          const colorName = rgbToClosestName(rgb);
          bucketCounts.set(colorName, (bucketCounts.get(colorName) || 0) + weight);
        }

        let topColor: ClothingColor = 'Black';
        let topCount = -1;
        for (const [name, count] of bucketCounts.entries()) {
          if (count > topCount) {
            topCount = count;
            topColor = name;
          }
        }
        resolve(topColor);
      } catch {
        resolve('Black');
      }
    };
    img.src = dataUrl;
  });
}

const COLOR_KEYWORDS: Array<[RegExp, ClothingColor]> = [
  [/\b(black|noir|obsidian|ebony|charcoal)\b/i, 'Black'],
  [/\b(ivory|cream|ecru|off[\s-]?white|eggshell)\b/i, 'Ivory'],
  [/\b(white|snow|chalk)\b/i, 'White'],
  [/\b(gray|grey|slate|silver[\s-]?gray|heather)\b/i, 'Gray'],
  [/\b(beige|tan|camel|stone|sand|khaki|taupe|oat|oatmeal)\b/i, 'Beige'],
  [/\b(brown|espresso|chocolate|cognac|chestnut|mocha|walnut)\b/i, 'Brown'],
  [/\b(navy|midnight|indigo)\b/i, 'Navy'],
  [/\b(blue|denim|cobalt|sky|azure|chambray)\b/i, 'Blue'],
  [/\b(olive|sage|moss|army)\b/i, 'Olive'],
  [/\b(green|emerald|forest|mint)\b/i, 'Green'],
  [/\b(burgundy|maroon|wine|oxblood|plum|bordeaux)\b/i, 'Burgundy'],
  [/\b(red|crimson|scarlet|cherry)\b/i, 'Red'],
  [/\b(pink|blush|rose|coral|magenta)\b/i, 'Pink'],
  [/\b(yellow|mustard|lemon|gold[\s-]?yellow)\b/i, 'Yellow'],
  [/\b(orange|rust|terracotta|amber|peach)\b/i, 'Orange'],
  [/\b(purple|lavender|lilac|violet)\b/i, 'Purple'],
  [/\b(gold|silver|bronze|metallic|chrome)\b/i, 'Metallic'],
];

const CATEGORY_KEYWORDS: Array<[RegExp, ClothingCategory]> = [
  [/\b(coat|trench|blazer|jacket|parka|puffer|trenchcoat|overcoat|vest|windbreaker|bomber)\b/i, 'Outerwear'],
  [/\b(dress|gown|jumpsuit|romper|sundress|slip)\b/i, 'Dresses'],
  [/\b(jeans|pants|trousers|slacks|shorts|skirt|leggings|joggers|chinos|denim)\b/i, 'Bottoms'],
  [/\b(boot|boots|shoe|shoes|sneaker|sneakers|loafer|loafers|heel|heels|sandal|sandals|flat|flats|mule|mules|pump|oxford)\b/i, 'Shoes'],
  [/\b(bag|tote|purse|handbag|clutch|backpack|crossbody|satchel|wallet)\b/i, 'Bags'],
  [/\b(necklace|bracelet|ring|earring|earrings|watch|jewelry|pendant|chain|hoops|bangle)\b/i, 'Jewelry'],
  [/\b(scarf|belt|hat|cap|beanie|sunglasses|glasses|glove|gloves|tie|headband|sock|socks)\b/i, 'Accessories'],
  [/\b(sweater|knit|shirt|blouse|tee|t-shirt|top|hoodie|cardigan|camisole|tank|polo|pullover|turtleneck|sweatshirt)\b/i, 'Tops'],
];

const MATERIAL_KEYWORDS: Array<[RegExp, string]> = [
  [/\bcashmere\b/i, 'Cashmere'],
  [/\bwool\b/i, 'Wool'],
  [/\bleather\b/i, 'Leather'],
  [/\bsuede\b/i, 'Suede'],
  [/\bdenim\b/i, 'Denim'],
  [/\blinen\b/i, 'Linen'],
  [/\bsilk\b/i, 'Silk'],
  [/\bsatin\b/i, 'Satin'],
  [/\bcotton\b/i, 'Cotton'],
  [/\bvelvet\b/i, 'Velvet'],
  [/\bknit\b/i, 'Knit'],
  [/\bfleece\b/i, 'Fleece'],
  [/\bgold\b/i, 'Gold'],
  [/\bsilver\b/i, 'Silver'],
];

const PATTERN_KEYWORDS: Array<[RegExp, ClothingPattern]> = [
  [/\bstripe|striped|pinstripe\b/i, 'Striped'],
  [/\bplaid|tartan|check|checked|gingham\b/i, 'Plaid'],
  [/\bfloral|flower|botanical\b/i, 'Floral'],
  [/\bpolka|dot|dotted\b/i, 'Polka Dot'],
  [/\bribbed|rib\b/i, 'Ribbed'],
  [/\bleopard|zebra|snake|animal\b/i, 'Animal Print'],
  [/\bgraphic|logo|print\b/i, 'Graphic'],
  [/\btextured|pebbled|boucle|tweed|cable\b/i, 'Textured'],
];

function cleanNameFromFilename(fileName: string): string {
  const base = fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\bIMG\s*\d+\b/gi, '')
    .replace(/\bDSC\s*\d+\b/gi, '')
    .replace(/\bScreenshot.*$/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!base || /^\d+$/.test(base)) {
    return '';
  }
  return base
    .split(' ')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ');
}

export async function analyzeClothingLocally(
  fileName: string,
  imageDataUrl: string
): Promise<LocalAnalysisSuggestion> {
  const sampledColor = await detectDominantColorFromDataUrl(imageDataUrl);
  const text = fileName.replace(/[_.-]+/g, ' ');

  let color: ClothingColor = sampledColor;
  for (const [re, matched] of COLOR_KEYWORDS) {
    if (re.test(text)) {
      color = matched;
      break;
    }
  }

  let category: ClothingCategory = 'Tops';
  for (const [re, matched] of CATEGORY_KEYWORDS) {
    if (re.test(text)) {
      category = matched;
      break;
    }
  }

  let material = 'Unknown';
  for (const [re, matched] of MATERIAL_KEYWORDS) {
    if (re.test(text)) {
      material = matched;
      break;
    }
  }

  let pattern: ClothingPattern = 'Solid';
  for (const [re, matched] of PATTERN_KEYWORDS) {
    if (re.test(text)) {
      pattern = matched;
      break;
    }
  }

  let seasons: Season[] = ['Spring', 'Fall'];
  if (category === 'Outerwear' || material === 'Wool' || material === 'Cashmere' || /\b(coat|boot|sweater|knit|fleece)\b/i.test(text)) {
    seasons = ['Fall', 'Winter', 'Spring'];
  } else if (/\b(linen|shorts|sandal|sundress|tank|camisole)\b/i.test(text)) {
    seasons = ['Spring', 'Summer'];
  } else if (category === 'Bags' || category === 'Jewelry' || material === 'Denim') {
    seasons = ['Spring', 'Summer', 'Fall', 'Winter'];
  }

  let formality: Formality = 'Casual';
  let occasions: Occasion[] = ['Casual', 'Weekend'];
  let style: StyleTag = 'Minimalist';

  if (/\b(blazer|suit|trouser|loafer|silk|oxford|trench)\b/i.test(text)) {
    formality = 'Business Casual';
    occasions = ['Work', 'Dinner', 'Casual'];
    style = 'Classic';
  } else if (/\b(gown|heel|clutch|formal|cocktail|velvet)\b/i.test(text)) {
    formality = 'Semi-Formal';
    occasions = ['Dinner', 'Formal'];
    style = 'Elegant';
  } else if (/\b(hoodie|sneaker|jogger|sweatshirt|track|gym|sport)\b/i.test(text)) {
    formality = 'Casual';
    occasions = ['Casual', 'Weekend', 'Workout'];
    style = 'Sporty';
  } else if (category === 'Shoes' || category === 'Bags') {
    formality = 'Smart Casual';
    occasions = ['Casual', 'Work', 'Dinner', 'Travel'];
  }

  const parsedName = cleanNameFromFilename(fileName);
  const singularFallback: Record<ClothingCategory, string> = {
    Tops: 'Top',
    Bottoms: 'Bottom',
    Shoes: 'Shoes',
    Outerwear: 'Jacket',
    Dresses: 'Dress',
    Bags: 'Bag',
    Jewelry: 'Jewelry Piece',
    Accessories: 'Accessory',
  };

  return {
    name: parsedName || `${color} ${singularFallback[category]}`,
    category,
    color,
    pattern,
    material,
    style,
    seasons,
    occasions,
    formality,
  };
}
