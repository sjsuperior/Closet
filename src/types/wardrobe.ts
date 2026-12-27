export type ClothingCategory =
  | 'Tops'
  | 'Bottoms'
  | 'Shoes'
  | 'Outerwear'
  | 'Dresses'
  | 'Bags'
  | 'Jewelry'
  | 'Accessories';

export type Season = 'Spring' | 'Summer' | 'Fall' | 'Winter';

export type Occasion =
  | 'Casual'
  | 'Work'
  | 'Dinner'
  | 'Formal'
  | 'Weekend'
  | 'Travel'
  | 'Workout';

export type Formality =
  | 'Casual'
  | 'Smart Casual'
  | 'Business Casual'
  | 'Semi-Formal'
  | 'Formal';

export type ClothingColor =
  | 'Black'
  | 'White'
  | 'Ivory'
  | 'Gray'
  | 'Beige'
  | 'Brown'
  | 'Navy'
  | 'Blue'
  | 'Green'
  | 'Olive'
  | 'Burgundy'
  | 'Red'
  | 'Pink'
  | 'Yellow'
  | 'Orange'
  | 'Purple'
  | 'Metallic'
  | 'Multicolor';

export type ClothingPattern =
  | 'Solid'
  | 'Striped'
  | 'Plaid'
  | 'Floral'
  | 'Polka Dot'
  | 'Ribbed'
  | 'Textured'
  | 'Graphic'
  | 'Animal Print'
  | 'Patterned';

export type StyleTag =
  | 'Minimalist'
  | 'Classic'
  | 'Casual'
  | 'Streetwear'
  | 'Elegant'
  | 'Bohemian'
  | 'Vintage'
  | 'Preppy'
  | 'Sporty'
  | 'Edgy';

export type OutfitSlot = 'outerwear' | 'top' | 'bottom' | 'shoes' | 'accessories';

export interface ClothingItem {
  id: string;
  name: string;
  category: ClothingCategory;
  color: string;
  secondaryColors?: string[];
  pattern: string;
  material: string;
  style: string;
  seasons: Season[];
  occasions: Occasion[];
  formality: Formality;
  brand: string;
  size?: string;
  notes?: string;
  imageUrl: string;
  imageHash?: string;
  favorite?: boolean;
  isSample?: boolean;
  createdAt: string;
}

export interface OutfitSlots {
  outerwear?: string;
  top?: string;
  bottom?: string;
  shoes?: string;
  accessories: string[];
}

export interface Outfit {
  id: string;
  name: string;
  slots: OutfitSlots;
  season: Season | 'All Season';
  occasion: Occasion;
  notes?: string;
  favorite?: boolean;
  collectionIds: string[];
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OutfitCollection {
  id: string;
  name: string;
  description: string;
  createdAt: string;
}

export interface CalendarEntry {
  id: string;
  date: string; // YYYY-MM-DD
  outfitId: string;
  worn: boolean;
  notes?: string;
  createdAt: string;
}

export interface StyleProfile {
  displayName: string;
  favoriteColors: string[];
  preferredStyles: string[];
  preferredFits: string[];
  inspirations: string;
  dislikes: string;
  city: string;
}

export interface StylistRecommendedOutfit {
  title: string;
  occasion: Occasion;
  season: Season | 'All Season';
  itemIds: string[];
  stylingNote: string;
  missingNote?: string;
  savedOutfitId?: string;
}

export interface InspirationKeyPiece {
  slot: string;
  description: string;
}

export interface InspirationAnalysis {
  overallVibe: string;
  colorPalette: string[];
  keyPieces: InspirationKeyPiece[];
  stylingDetails: string[];
  suitableOccasions: string[];
  suitableSeasons: string[];
  matchedItemIds: string[];
}

export interface StylistMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  outfits?: StylistRecommendedOutfit[];
  tips?: string[];
  inspiration?: InspirationAnalysis;
  weatherUsed?: string;
  source?: 'offline' | 'qwen';
  createdAt: string;
}

export interface WardrobeState {
  version: number;
  items: ClothingItem[];
  outfits: Outfit[];
  collections: OutfitCollection[];
  calendarEntries: CalendarEntry[];
  styleProfile: StyleProfile;
  stylistHistory: StylistMessage[];
  samplesDismissed?: boolean;
}

export type BulkImportStatus = 'pending' | 'processing' | 'done' | 'failed';

export interface BulkImportDraft {
  id: string;
  fileName: string;
  displayImageUrl: string;
  aiImageUrl: string;
  aiSizeBytes: number;
  imageHash: string;
  status: BulkImportStatus;
  error?: string;
  selected: boolean;
  isDuplicate: boolean;
  duplicateReason?: string;
  name: string;
  category: ClothingCategory;
  color: string;
  secondaryColors: string[];
  pattern: string;
  material: string;
  style: string;
  seasons: Season[];
  occasions: Occasion[];
  formality: Formality;
  brand: string;
  size: string;
  notes: string;
}

export interface BulkImportSession {
  id: string;
  updatedAt: string;
  drafts: BulkImportDraft[];
}

export type ActiveView =
  | 'closet'
  | 'builder'
  | 'stylist'
  | 'calendar'
  | 'collections'
  | 'profile'
  | 'storage';

export const CATEGORIES: ClothingCategory[] = [
  'Tops',
  'Bottoms',
  'Shoes',
  'Outerwear',
  'Dresses',
  'Bags',
  'Jewelry',
  'Accessories',
];

export const COLORS: ClothingColor[] = [
  'Black',
  'White',
  'Ivory',
  'Gray',
  'Beige',
  'Brown',
  'Navy',
  'Blue',
  'Green',
  'Olive',
  'Burgundy',
  'Red',
  'Pink',
  'Yellow',
  'Orange',
  'Purple',
  'Metallic',
  'Multicolor',
];

export const PATTERNS: ClothingPattern[] = [
  'Solid',
  'Striped',
  'Plaid',
  'Floral',
  'Polka Dot',
  'Ribbed',
  'Textured',
  'Graphic',
  'Animal Print',
  'Patterned',
];

export const STYLES: StyleTag[] = [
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

export const SEASONS: Season[] = ['Spring', 'Summer', 'Fall', 'Winter'];

export const OCCASIONS: Occasion[] = [
  'Casual',
  'Work',
  'Dinner',
  'Formal',
  'Weekend',
  'Travel',
  'Workout',
];

export const FORMALITIES: Formality[] = [
  'Casual',
  'Smart Casual',
  'Business Casual',
  'Semi-Formal',
  'Formal',
];

export const FIT_OPTIONS: string[] = [
  'Tailored',
  'Relaxed',
  'Oversized',
  'Slim',
  'Structured',
  'Flowy',
  'High-waisted',
  'Cropped',
];

export const COLOR_SWATCHES: Record<string, string> = {
  Black: '#181818',
  White: '#FFFFFF',
  Ivory: '#F3EFE4',
  Gray: '#8E8E8A',
  Beige: '#D2C2AB',
  Brown: '#6D4C37',
  Navy: '#1E2D45',
  Blue: '#3F648C',
  Green: '#3C6A4E',
  Olive: '#6A6E45',
  Burgundy: '#6B2737',
  Red: '#A63030',
  Pink: '#D9A1AF',
  Yellow: '#DFC260',
  Orange: '#C96F3B',
  Purple: '#644E78',
  Metallic: '#B6B4AE',
  Multicolor: '#7C7A75',
};

export function getSlotForCategory(category: ClothingCategory): OutfitSlot {
  if (category === 'Outerwear') return 'outerwear';
  if (category === 'Tops' || category === 'Dresses') return 'top';
  if (category === 'Bottoms') return 'bottom';
  if (category === 'Shoes') return 'shoes';
  return 'accessories';
}

export function getAllItemIdsFromOutfit(outfit: Outfit): string[] {
  const ids: string[] = [];
  if (outfit.slots.outerwear) ids.push(outfit.slots.outerwear);
  if (outfit.slots.top) ids.push(outfit.slots.top);
  if (outfit.slots.bottom) ids.push(outfit.slots.bottom);
  if (outfit.slots.shoes) ids.push(outfit.slots.shoes);
  if (Array.isArray(outfit.slots.accessories)) {
    ids.push(...outfit.slots.accessories);
  }
  return Array.from(new Set(ids));
}

export function itemIdsToSlots(itemIds: string[], items: ClothingItem[]): OutfitSlots {
  const byId = new Map(items.map((item) => [item.id, item]));
  const slots: OutfitSlots = { accessories: [] };
  for (const id of itemIds) {
    const item = byId.get(id);
    if (!item) continue;
    const slot = getSlotForCategory(item.category);
    if (slot === 'outerwear' && !slots.outerwear) {
      slots.outerwear = id;
    } else if (slot === 'top' && !slots.top) {
      slots.top = id;
    } else if (slot === 'bottom' && !slots.bottom) {
      slots.bottom = id;
    } else if (slot === 'shoes' && !slots.shoes) {
      slots.shoes = id;
    } else {
      slots.accessories.push(id);
    }
  }
  return slots;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatHumanDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
