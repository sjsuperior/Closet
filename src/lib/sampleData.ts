import type {
  ClothingItem,
  Outfit,
  OutfitCollection,
  StyleProfile,
  WardrobeState,
} from '../types/wardrobe';

import ivorySweaterImg from '../assets/images/garment_ivory_sweater_1798353235620.jpg';
import blackBlazerImg from '../assets/images/garment_black_blazer_1798353237530.jpg';
import camelTrenchImg from '../assets/images/garment_camel_trench_1798353234970.jpg';
import indigoJeansImg from '../assets/images/garment_indigo_jeans_1798353235568.jpg';
import blackBootsImg from '../assets/images/garment_black_boots_1798353237974.jpg';
import leatherToteImg from '../assets/images/garment_leather_tote_1798353239025.jpg';

const now = new Date().toISOString();

export const SAMPLE_ITEMS: ClothingItem[] = [
  {
    id: 'sample_ivory_sweater',
    name: 'Ivory Ribbed Cashmere Sweater',
    category: 'Tops',
    color: 'Ivory',
    pattern: 'Ribbed',
    material: 'Cashmere',
    style: 'Minimalist',
    seasons: ['Fall', 'Winter', 'Spring'],
    occasions: ['Casual', 'Work', 'Dinner', 'Weekend'],
    formality: 'Smart Casual',
    brand: 'Sample Piece',
    notes: 'Soft crewneck knit ideal for layering beneath blazers or coats.',
    imageUrl: ivorySweaterImg,
    favorite: true,
    isSample: true,
    createdAt: now,
  },
  {
    id: 'sample_black_blazer',
    name: 'Tailored Black Wool Blazer',
    category: 'Outerwear',
    color: 'Black',
    pattern: 'Solid',
    material: 'Wool',
    style: 'Classic',
    seasons: ['Fall', 'Winter', 'Spring'],
    occasions: ['Work', 'Dinner', 'Formal'],
    formality: 'Business Casual',
    brand: 'Sample Piece',
    notes: 'Single-breasted tailored silhouette with notched lapels.',
    imageUrl: blackBlazerImg,
    favorite: true,
    isSample: true,
    createdAt: now,
  },
  {
    id: 'sample_camel_trench',
    name: 'Stone Beige Trench Coat',
    category: 'Outerwear',
    color: 'Beige',
    pattern: 'Solid',
    material: 'Cotton',
    style: 'Classic',
    seasons: ['Spring', 'Fall'],
    occasions: ['Work', 'Travel', 'Weekend', 'Casual'],
    formality: 'Smart Casual',
    brand: 'Sample Piece',
    notes: 'Belted double-breasted cotton gabardine coat for breezy or rainy days.',
    imageUrl: camelTrenchImg,
    favorite: false,
    isSample: true,
    createdAt: now,
  },
  {
    id: 'sample_indigo_jeans',
    name: 'Straight Indigo Denim Jeans',
    category: 'Bottoms',
    color: 'Navy',
    pattern: 'Solid',
    material: 'Denim',
    style: 'Minimalist',
    seasons: ['Spring', 'Summer', 'Fall', 'Winter'],
    occasions: ['Casual', 'Weekend', 'Dinner', 'Travel'],
    formality: 'Casual',
    brand: 'Sample Piece',
    notes: 'Clean dark-wash straight-leg jeans with subtle tonal stitching.',
    imageUrl: indigoJeansImg,
    favorite: true,
    isSample: true,
    createdAt: now,
  },
  {
    id: 'sample_black_boots',
    name: 'Black Leather Chelsea Boots',
    category: 'Shoes',
    color: 'Black',
    pattern: 'Solid',
    material: 'Leather',
    style: 'Minimalist',
    seasons: ['Fall', 'Winter', 'Spring'],
    occasions: ['Casual', 'Work', 'Dinner', 'Travel', 'Weekend'],
    formality: 'Smart Casual',
    brand: 'Sample Piece',
    notes: 'Smooth black leather ankle boots with a low stacked heel.',
    imageUrl: blackBootsImg,
    favorite: true,
    isSample: true,
    createdAt: now,
  },
  {
    id: 'sample_leather_tote',
    name: 'Black Pebbled Leather Tote',
    category: 'Bags',
    color: 'Black',
    pattern: 'Textured',
    material: 'Leather',
    style: 'Classic',
    seasons: ['Spring', 'Summer', 'Fall', 'Winter'],
    occasions: ['Work', 'Travel', 'Casual', 'Weekend'],
    formality: 'Business Casual',
    brand: 'Sample Piece',
    notes: 'Structured everyday shoulder tote with brushed silver hardware.',
    imageUrl: leatherToteImg,
    favorite: false,
    isSample: true,
    createdAt: now,
  },
];

export const SAMPLE_COLLECTIONS: OutfitCollection[] = [
  {
    id: 'col_everyday',
    name: 'Minimalist Capsule',
    description: 'Timeless neutral pairings for effortless everyday dressing.',
    createdAt: now,
  },
  {
    id: 'col_work_dinner',
    name: 'Desk to Dinner',
    description: 'Polished silhouettes that transition from meetings to evenings out.',
    createdAt: now,
  },
];

export const SAMPLE_OUTFITS: Outfit[] = [
  {
    id: 'outfit_evening_tailoring',
    name: 'Evening Denim & Tailoring',
    slots: {
      outerwear: 'sample_black_blazer',
      top: 'sample_ivory_sweater',
      bottom: 'sample_indigo_jeans',
      shoes: 'sample_black_boots',
      accessories: ['sample_leather_tote'],
    },
    season: 'Fall',
    occasion: 'Dinner',
    notes: 'Effortless monochrome layers anchored with crisp dark denim.',
    favorite: true,
    collectionIds: ['col_everyday', 'col_work_dinner'],
    isSample: true,
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'outfit_rainy_errands',
    name: 'Classic Trench & Knit',
    slots: {
      outerwear: 'sample_camel_trench',
      top: 'sample_ivory_sweater',
      bottom: 'sample_indigo_jeans',
      shoes: 'sample_black_boots',
      accessories: ['sample_leather_tote'],
    },
    season: 'Spring',
    occasion: 'Weekend',
    notes: 'Light rain-ready look with warm stone beige contrast.',
    favorite: false,
    collectionIds: ['col_everyday'],
    isSample: true,
    createdAt: now,
    updatedAt: now,
  },
];

export const DEFAULT_STYLE_PROFILE: StyleProfile = {
  displayName: '',
  favoriteColors: ['Black', 'Ivory', 'Beige', 'Navy'],
  preferredStyles: ['Minimalist', 'Classic'],
  preferredFits: ['Tailored', 'Relaxed'],
  inspirations: '',
  dislikes: '',
  city: '',
};

export function createInitialWardrobeState(): WardrobeState {
  return {
    version: 1,
    items: SAMPLE_ITEMS,
    outfits: SAMPLE_OUTFITS,
    collections: SAMPLE_COLLECTIONS,
    calendarEntries: [],
    styleProfile: DEFAULT_STYLE_PROFILE,
    stylistHistory: [],
    samplesDismissed: false,
  };
}

export function createEmptyWardrobeState(): WardrobeState {
  return {
    version: 1,
    items: [],
    outfits: [],
    collections: [],
    calendarEntries: [],
    styleProfile: DEFAULT_STYLE_PROFILE,
    stylistHistory: [],
    samplesDismissed: true,
  };
}
