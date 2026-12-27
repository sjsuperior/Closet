import {
  getSlotForCategory,
  type ClothingItem,
  type Occasion,
  type Season,
  type StyleProfile,
  type StyleTag,
  type StylistRecommendedOutfit,
} from '../types/wardrobe';

const NEUTRALS = new Set(['Black', 'White', 'Ivory', 'Gray', 'Beige', 'Brown', 'Navy', 'Metallic']);
const WARM_COLORS = new Set(['Beige', 'Brown', 'Ivory', 'Burgundy', 'Red', 'Yellow', 'Orange', 'Pink']);
const COOL_COLORS = new Set(['Navy', 'Blue', 'Green', 'Olive', 'Purple', 'Gray', 'White', 'Black']);

const NUMBER_WORDS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
};

function parseRequestedCount(lower: string): number {
  const digitMatch = lower.match(/\b([1-6])\s*(?:outfit|look|idea|combination)/);
  if (digitMatch) return Math.min(6, Math.max(1, Number(digitMatch[1])));
  for (const [word, num] of Object.entries(NUMBER_WORDS)) {
    if (new RegExp(`\\b${word}\\s+(?:\\w+\\s+)?(?:outfit|look|idea|combination)`).test(lower)) {
      return num;
    }
  }
  return 2;
}

function parseOccasion(lower: string): Occasion | null {
  if (/\b(dinner|date|evening|night out|restaurant|party)\b/.test(lower)) return 'Dinner';
  if (/\b(work|office|meeting|business|interview|professional|desk)\b/.test(lower)) return 'Work';
  if (/\b(formal|wedding|gala|cocktail|black tie|dressy)\b/.test(lower)) return 'Formal';
  if (/\b(travel|airport|flight|vacation|trip)\b/.test(lower)) return 'Travel';
  if (/\b(workout|gym|run|exercise|active|athleisure)\b/.test(lower)) return 'Workout';
  if (/\b(weekend|brunch|errands|coffee|relaxed|lounge)\b/.test(lower)) return 'Weekend';
  if (/\b(casual|everyday|daily)\b/.test(lower)) return 'Casual';
  return null;
}

function parseSeason(lower: string, weatherText: string): Season | null {
  const combined = `${lower} ${weatherText.toLowerCase()}`;
  if (/\b(summer|hot|heat|sunny|warm weather|beach)\b/.test(combined)) return 'Summer';
  if (/\b(winter|cold|freezing|snow|chilly|frost)\b/.test(combined)) return 'Winter';
  if (/\b(fall|autumn|crisp|cool)\b/.test(combined)) return 'Fall';
  if (/\b(spring|mild|rainy|rain|drizzle|breezy)\b/.test(combined)) return 'Spring';

  // Temperature detection (Fahrenheit or Celsius)
  const fMatch = weatherText.match(/(-?\d+)\s*°?\s*f\b/i);
  if (fMatch) {
    const f = Number(fMatch[1]);
    if (f >= 76) return 'Summer';
    if (f <= 48) return 'Winter';
    if (f <= 64) return 'Fall';
    return 'Spring';
  }
  const cMatch = weatherText.match(/(-?\d+)\s*°?\s*c\b/i);
  if (cMatch) {
    const c = Number(cMatch[1]);
    if (c >= 24) return 'Summer';
    if (c <= 9) return 'Winter';
    if (c <= 18) return 'Fall';
    return 'Spring';
  }
  return null;
}

function parseStyle(lower: string): StyleTag | null {
  const styles: StyleTag[] = [
    'Minimalist',
    'Classic',
    'Casual',
    'Streetwear',
    'Elegant',
    'Bohemian',
    'Vintage',
    'Preppy',
    'Sporty',
    'Edgy',
  ];
  for (const s of styles) {
    if (lower.includes(s.toLowerCase())) return s;
  }
  if (/\b(chic|polished|elevated|sophisticated|fashionable)\b/.test(lower)) return 'Classic';
  return null;
}

function parseDislikedTokens(dislikes: string): string[] {
  if (!dislikes.trim()) return [];
  return dislikes
    .toLowerCase()
    .split(/[,;\n]+/)
    .map((s) => s.replace(/\b(no|avoid|hate|dislike|never|dont|don't|wear)\b/g, '').trim())
    .filter((s) => s.length >= 3);
}

function scoreColorPair(a: string, b: string): number {
  if (a === b) return 3; // monochrome chic
  if (NEUTRALS.has(a) || NEUTRALS.has(b)) return 3;
  if (WARM_COLORS.has(a) && WARM_COLORS.has(b)) return 2;
  if (COOL_COLORS.has(a) && COOL_COLORS.has(b)) return 2;
  return 0.5;
}

function scoreItem(
  item: ClothingItem,
  opts: {
    occasion: Occasion | null;
    season: Season | null;
    style: StyleTag | null;
    profile: StyleProfile;
    wearCounts: Record<string, number>;
    dislikedTokens: string[];
    wantsRainOuter: boolean;
    wantsFashionable: boolean;
  }
): number {
  let score = 1;
  const hay = `${item.name} ${item.color} ${item.material} ${item.pattern} ${item.style} ${item.category}`.toLowerCase();

  // Strictly penalize disliked keywords
  for (const tok of opts.dislikedTokens) {
    if (hay.includes(tok)) score -= 8;
  }

  if (opts.occasion && item.occasions.includes(opts.occasion)) score += 4;
  if (opts.season && item.seasons.includes(opts.season)) score += 3.5;
  if (opts.style && item.style.toLowerCase() === opts.style.toLowerCase()) score += 4;

  // Profile preferences
  if (opts.profile.favoriteColors.includes(item.color)) score += 1.8;
  if (opts.profile.preferredStyles.includes(item.style)) score += 2.0;

  if (opts.wantsRainOuter && item.category === 'Outerwear') {
    if (/trench|rain|coat|jacket|gabardine|water/i.test(hay)) score += 4;
  }

  if (opts.wantsFashionable) {
    if (item.formality === 'Smart Casual' || item.formality === 'Business Casual' || item.formality === 'Semi-Formal') {
      score += 2;
    }
    if (item.style === 'Classic' || item.style === 'Minimalist' || item.style === 'Elegant') {
      score += 1.5;
    }
  }

  if (item.favorite) score += 0.8;
  // Subtle nudge to surface less-worn pieces for variety
  const wears = opts.wearCounts[item.id] || 0;
  score += Math.max(0, 0.6 - wears * 0.1);

  return score;
}

function findReferencedItems(lower: string, items: ClothingItem[]): ClothingItem[] {
  const matched: ClothingItem[] = [];
  for (const item of items) {
    const words = item.name
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length >= 4);
    const colorWord = item.color.toLowerCase();
    const mentionsColor = colorWord.length >= 3 && lower.includes(colorWord);
    const matchedWords = words.filter((w) => lower.includes(w));
    if (matchedWords.length >= 2 || (mentionsColor && matchedWords.length >= 1)) {
      matched.push(item);
    }
  }
  return matched;
}

function generateOutfitTitle(
  chosen: ClothingItem[],
  occasion: Occasion,
  season: Season | 'All Season',
  style: StyleTag | null,
  index: number
): string {
  const hero = chosen.find((i) => i.category === 'Outerwear') || chosen[0];
  const colorSet = new Set(chosen.map((i) => i.color));
  if (style === 'Minimalist' && colorSet.size <= 2) {
    return index === 0 ? 'Monochrome Minimalist Edit' : 'Quiet Neutral Layers';
  }
  if (occasion === 'Dinner') {
    const titles = ['Evening Denim & Tailoring', 'Candlelight Smart Casual', 'Refined Dinner Layers'];
    return titles[index % titles.length];
  }
  if (occasion === 'Work') {
    const titles = ['Polished Office Uniform', 'Structured Workday Look', 'Desk-Ready Tailoring'];
    return titles[index % titles.length];
  }
  if (season === 'Summer') {
    const titles = ['Easy Warm-Weather Edit', 'Breezy Summer Pairing', 'Sun-Ready Essentials'];
    return titles[index % titles.length];
  }
  if (season === 'Winter') {
    const titles = ['Warm Layered Uniform', 'Cold-Weather Classic', 'Cozy Tailored Layers'];
    return titles[index % titles.length];
  }
  if (hero) {
    const shortNoun = hero.name.split(' ').slice(-1)[0];
    return `${hero.color} ${shortNoun} Edit`;
  }
  return `${occasion} Look ${index + 1}`;
}

export interface LocalStylistResult {
  reply: string;
  outfits: StylistRecommendedOutfit[];
}

/**
 * 100% free, offline, rule-based outfit recommendation engine.
 * Reads the user's request, Personal Style Profile, and optional weather,
 * and assembles coordinated outfits STRICTLY from items the user owns.
 */
export function generateLocalStylingRecommendations(params: {
  message: string;
  wardrobe: ClothingItem[];
  styleProfile: StyleProfile;
  wearCounts: Record<string, number>;
  weather: string;
  attachedItemIds: string[];
}): LocalStylistResult {
  const { message, wardrobe, styleProfile, wearCounts, weather, attachedItemIds } = params;
  const lower = message.toLowerCase();

  if (wardrobe.length === 0) {
    return {
      reply:
        'Your closet is empty right now. Upload a few clothing photos first and I will assemble coordinated outfits exclusively from what you own.',
      outfits: [],
    };
  }

  const requestedCount = parseRequestedCount(lower);
  const parsedOccasion = parseOccasion(lower);
  const parsedSeason = parseSeason(lower, weather);
  const parsedStyle = parseStyle(lower);
  const dislikes = parseDislikedTokens(styleProfile.dislikes);
  const wantsRainOuter = /\b(rain|rainy|drizzle|umbrella|storm|wet|windy|breezy)\b/.test(
    `${lower} ${weather.toLowerCase()}`
  );
  const wantsFashionable = /\b(fashionable|elevate|upgrade|better|refine|chic|stylish|dress up)\b/.test(lower);

  const byId = new Map(wardrobe.map((i) => [i.id, i]));
  const attachedItems = attachedItemIds.map((id) => byId.get(id)).filter((i): i is ClothingItem => Boolean(i));
  const referenced = attachedItems.length > 0 ? attachedItems : findReferencedItems(lower, wardrobe);

  const scoredOpts = {
    occasion: parsedOccasion,
    season: parsedSeason,
    style: parsedStyle,
    profile: styleProfile,
    wearCounts,
    dislikedTokens: dislikes,
    wantsRainOuter,
    wantsFashionable,
  };

  const buckets = {
    outerwear: wardrobe
      .filter((i) => getSlotForCategory(i.category) === 'outerwear')
      .sort((a, b) => scoreItem(b, scoredOpts) - scoreItem(a, scoredOpts)),
    top: wardrobe
      .filter((i) => getSlotForCategory(i.category) === 'top')
      .sort((a, b) => scoreItem(b, scoredOpts) - scoreItem(a, scoredOpts)),
    bottom: wardrobe
      .filter((i) => getSlotForCategory(i.category) === 'bottom')
      .sort((a, b) => scoreItem(b, scoredOpts) - scoreItem(a, scoredOpts)),
    shoes: wardrobe
      .filter((i) => getSlotForCategory(i.category) === 'shoes')
      .sort((a, b) => scoreItem(b, scoredOpts) - scoreItem(a, scoredOpts)),
    accessories: wardrobe
      .filter((i) => getSlotForCategory(i.category) === 'accessories')
      .sort((a, b) => scoreItem(b, scoredOpts) - scoreItem(a, scoredOpts)),
  };

  // Pin any explicitly requested or attached items to the front of their slot
  const pinnedBySlot = new Map<string, ClothingItem>();
  for (const item of referenced) {
    const slot = getSlotForCategory(item.category);
    if (!pinnedBySlot.has(slot)) {
      pinnedBySlot.set(slot, item);
    }
  }

  const topsPool = pinnedBySlot.has('top') ? [pinnedBySlot.get('top')!] : buckets.top.length > 0 ? buckets.top : [undefined];
  const bottomsPool = pinnedBySlot.has('bottom')
    ? [pinnedBySlot.get('bottom')!]
    : buckets.bottom.length > 0
      ? buckets.bottom
      : [undefined];
  const outerPool = pinnedBySlot.has('outerwear')
    ? [pinnedBySlot.get('outerwear')!]
    : parsedSeason === 'Summer' && !wantsRainOuter
      ? [undefined, ...buckets.outerwear]
      : [...buckets.outerwear, undefined];
  const shoesPool = pinnedBySlot.has('shoes')
    ? [pinnedBySlot.get('shoes')!]
    : buckets.shoes.length > 0
      ? buckets.shoes
      : [undefined];
  const accPool = pinnedBySlot.has('accessories')
    ? [pinnedBySlot.get('accessories')!]
    : [...buckets.accessories, undefined];

  interface Candidate {
    items: ClothingItem[];
    signature: string;
    totalScore: number;
  }

  const candidates: Candidate[] = [];
  const seen = new Set<string>();

  for (const top of topsPool.slice(0, 5)) {
    const isDress = top?.category === 'Dresses';
    const bList = isDress ? [undefined] : bottomsPool.slice(0, 5);
    for (const bottom of bList) {
      for (const outer of outerPool.slice(0, 4)) {
        for (const shoe of shoesPool.slice(0, 3)) {
          for (const acc of accPool.slice(0, 3)) {
            const combo = [outer, top, bottom, shoe, acc].filter((x): x is ClothingItem => Boolean(x));
            if (combo.length < 2 && wardrobe.length >= 2) continue;
            if (combo.length === 0) continue;

            // Ensure every attached/referenced item is kept (except when refining an attached outfit with swaps)
            if (attachedItems.length === 0 && referenced.length > 0) {
              const allIncluded = referenced.every((r) => combo.some((c) => c.id === r.id));
              if (!allIncluded) continue;
            }

            const sig = combo
              .map((c) => c.id)
              .sort()
              .join('|');
            if (seen.has(sig)) continue;
            seen.add(sig);

            let total = combo.reduce((sum, item) => sum + scoreItem(item, scoredOpts), 0);

            // Reward harmonious color pairings across pieces
            let harmony = 0;
            for (let i = 0; i < combo.length; i++) {
              for (let j = i + 1; j < combo.length; j++) {
                harmony += scoreColorPair(combo[i].color, combo[j].color);
              }
            }
            total += harmony * 0.4;

            // Slightly reward complete outfits with outerwear or accessories for polish
            if (outer && (parsedSeason !== 'Summer' || wantsRainOuter || wantsFashionable)) total += 1.5;
            if (acc && wantsFashionable) total += 1.5;

            // If refining an attached outfit, gently reward adding at least 1 fresh upgrade piece
            if (wantsFashionable && attachedItems.length > 0) {
              const attachedSet = new Set(attachedItems.map((i) => i.id));
              const addsNew = combo.some((c) => !attachedSet.has(c.id));
              if (addsNew) total += 3.0;
            }

            candidates.push({ items: combo, signature: sig, totalScore: total });
          }
        }
      }
    }
  }

  candidates.sort((a, b) => b.totalScore - a.totalScore);
  const selected = candidates.slice(0, requestedCount);

  if (selected.length === 0) {
    return {
      reply:
        'I checked your closet, and you currently need a couple more pieces to form a full outfit matching that request.',
      outfits: [],
    };
  }

  const effectiveOccasion: Occasion = parsedOccasion || 'Casual';
  const effectiveSeason: Season | 'All Season' = parsedSeason || 'All Season';

  const outfits: StylistRecommendedOutfit[] = selected.map((cand, idx) => {
    const missingParts: string[] = [];
    const hasTop = cand.items.some((i) => i.category === 'Tops' || i.category === 'Dresses');
    const hasBottom = cand.items.some((i) => i.category === 'Bottoms' || i.category === 'Dresses');
    const hasShoe = cand.items.some((i) => i.category === 'Shoes');
    if (!hasTop) missingParts.push('a top');
    if (!hasBottom) missingParts.push('bottoms');
    if (!hasShoe) missingParts.push('shoes');

    const outer = cand.items.find((i) => i.category === 'Outerwear');
    const acc = cand.items.find((i) => getSlotForCategory(i.category) === 'accessories');
    const colors = Array.from(new Set(cand.items.map((i) => i.color)));

    const tips: string[] = [];
    if (colors.length <= 2) {
      tips.push(`Keeps a clean ${colors.join(' & ').toLowerCase()} palette for an intentional silhouette.`);
    } else {
      tips.push(`Balances ${colors.slice(0, 3).join(', ').toLowerCase()} tones across your layers.`);
    }
    if (outer) {
      tips.push(`Wear your ${outer.name.toLowerCase()} open or lightly belted for structured contrast.`);
    }
    if (acc) {
      tips.push(`Finish with your ${acc.name.toLowerCase()} to pull the look together.`);
    }
    if (parsedSeason === 'Summer' && outer) {
      tips.push('Drape or remove the outer layer if temperatures climb during the day.');
    }

    return {
      title: generateOutfitTitle(cand.items, effectiveOccasion, effectiveSeason, parsedStyle, idx),
      occasion: effectiveOccasion,
      season: effectiveSeason,
      itemIds: cand.items.map((i) => i.id),
      stylingNote: tips.join(' '),
      missingNote:
        missingParts.length > 0
          ? `Your closet doesn't have ${missingParts.join(' or ')} right now — showing the best pairing from what you own.`
          : undefined,
    };
  });

  const fewerNote =
    selected.length < requestedCount
      ? ` You asked for ${requestedCount}, and based on your current ${wardrobe.length} pieces these are the ${selected.length} distinct combinations available.`
      : '';

  const contextPieces: string[] = [];
  if (parsedOccasion) contextPieces.push(parsedOccasion.toLowerCase());
  if (parsedSeason) contextPieces.push(parsedSeason.toLowerCase());
  if (parsedStyle) contextPieces.push(parsedStyle.toLowerCase());
  if (weather.trim()) contextPieces.push(`weather (${weather.trim()})`);

  const intro =
    contextPieces.length > 0
      ? `Using our free offline stylist, I put together ${selected.length} outfit${selected.length === 1 ? '' : 's'} tailored for ${contextPieces.join(', ')} using only items in your closet.`
      : `Using our free offline stylist, here ${selected.length === 1 ? 'is a look' : `are ${selected.length} looks`} coordinated from the clothes you own and your style profile.`;

  return {
    reply: `${intro}${fewerNote}`,
    outfits,
  };
}
