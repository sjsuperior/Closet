import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, Heart, Plus, X, Upload, Sparkles } from 'lucide-react';
import {
  CATEGORIES,
  SEASONS,
  OCCASIONS,
  STYLES,
  COLOR_SWATCHES,
  type BulkImportSession,
  type ClothingItem,
} from '../types/wardrobe';
import { GarmentImage } from '../components/GarmentImage';

interface ClosetViewProps {
  items: ClothingItem[];
  hasSampleItems: boolean;
  pendingBulkSession: BulkImportSession | null;
  onOpenUpload: () => void;
  onOpenBulkImport: () => void;
  onSelectItem: (item: ClothingItem) => void;
  onToggleFavorite: (itemId: string) => void;
  onRemoveSamples: () => void;
}

export function ClosetView({
  items,
  hasSampleItems,
  pendingBulkSession,
  onOpenUpload,
  onOpenBulkImport,
  onSelectItem,
  onToggleFavorite,
  onRemoveSamples,
}: ClosetViewProps) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [color, setColor] = useState('All');
  const [season, setSeason] = useState('All');
  const [style, setStyle] = useState('All');
  const [occasion, setOccasion] = useState('All');
  const [brand, setBrand] = useState('All');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const availableColors = useMemo(() => {
    return Array.from(new Set(items.map((i) => i.color).filter(Boolean))).sort();
  }, [items]);

  const availableBrands = useMemo(() => {
    return Array.from(new Set(items.map((i) => i.brand).filter(Boolean))).sort();
  }, [items]);

  const availableStyles = useMemo(() => {
    const used = new Set(items.map((i) => i.style).filter(Boolean));
    return STYLES.filter((s) => used.has(s));
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (color !== 'All' && item.color !== color) return false;
      if (season !== 'All' && !item.seasons.includes(season as (typeof SEASONS)[number])) return false;
      if (style !== 'All' && item.style !== style) return false;
      if (occasion !== 'All' && !item.occasions.includes(occasion as (typeof OCCASIONS)[number])) return false;
      if (brand !== 'All' && item.brand !== brand) return false;
      if (onlyFavorites && !item.favorite) return false;
      if (q) {
        const hay = `${item.name} ${item.category} ${item.color} ${item.material} ${item.style} ${item.brand} ${item.pattern} ${item.occasions.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, search, category, color, season, style, occasion, brand, onlyFavorites]);

  const activeFilterCount = [
    color !== 'All',
    season !== 'All',
    style !== 'All',
    occasion !== 'All',
    brand !== 'All',
    onlyFavorites,
  ].filter(Boolean).length;

  const hasAnyFilter = category !== 'All' || activeFilterCount > 0 || search.trim().length > 0;

  const clearFilters = () => {
    setSearch('');
    setCategory('All');
    setColor('All');
    setSeason('All');
    setStyle('All');
    setOccasion('All');
    setBrand('All');
    setOnlyFavorites(false);
  };

  const pendingTotal = pendingBulkSession?.drafts.length ?? 0;
  const pendingDone = pendingBulkSession?.drafts.filter((d) => d.status === 'done').length ?? 0;
  const pendingLeft = pendingBulkSession?.drafts.filter((d) => d.status === 'pending' || d.status === 'failed').length ?? 0;

  return (
    <div className="space-y-6 animate-panel-in">
      {/* Unfinished Bulk Import Recovery Banner */}
      {pendingBulkSession && pendingTotal > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-white border border-[#141413] rounded-xl text-xs">
          <div className="space-y-0.5">
            <p className="font-semibold text-[#141413]">
              Unfinished bulk import saved ({pendingDone} of {pendingTotal} analyzed)
            </p>
            <p className="text-[#5C5C58]">
              {pendingLeft > 0
                ? `${pendingLeft} photo${pendingLeft === 1 ? '' : 's'} left — resume anytime without re-analyzing completed photos.`
                : 'Ready to review and save your tagged items to your closet.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenBulkImport}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] whitespace-nowrap transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Resume Import
          </button>
        </div>
      )}

      {/* Slim editorial starter notice */}
      {hasSampleItems && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-[#F0F0EE] border border-[#E5E5E2] rounded-lg text-xs text-[#5C5C58]">
          <span>
            Exploring with 6 sample pieces so you can try filtering, outfits, and styling right away.
          </span>
          <button
            type="button"
            onClick={onRemoveSamples}
            className="font-medium text-[#141413] underline underline-offset-4 hover:text-[#6B2737] whitespace-nowrap transition-colors"
          >
            Remove samples
          </button>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#757570] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by item, color, fabric, or brand..."
              className="w-full pl-10 pr-9 py-2.5 text-sm bg-white border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none placeholder:text-[#8C8C87]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#757570] hover:text-[#141413]"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenBulkImport}
              className="min-h-[42px] px-3.5 flex items-center gap-1.5 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Bulk Import with AI
            </button>

            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              className={`min-h-[42px] px-3.5 flex items-center gap-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                onlyFavorites
                  ? 'bg-[#FDF2F4] border-[#6B2737] text-[#6B2737]'
                  : 'bg-white border-[#E5E5E2] text-[#5C5C58] hover:border-[#141413]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-current' : ''}`} />
              Favorites
            </button>

            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`min-h-[42px] px-3.5 flex items-center gap-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                showFilters || activeFilterCount > 0
                  ? 'bg-[#141413] border-[#141413] text-white'
                  : 'bg-white border-[#E5E5E2] text-[#141413] hover:border-[#141413]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filters
              {activeFilterCount > 0 && <span className="tabular-nums">({activeFilterCount})</span>}
            </button>
          </div>
        </div>

        {/* Interactive Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {['All', ...CATEGORIES].map((cat) => {
            const count = cat === 'All' ? items.length : items.filter((i) => i.category === cat).length;
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#141413] text-white'
                    : 'bg-transparent text-[#5C5C58] hover:bg-[#F0F0EE] hover:text-[#141413]'
                }`}
              >
                {cat}
                {count > 0 && (
                  <span className={`ml-1.5 tabular-nums ${active ? 'text-white/70' : 'text-[#8C8C87]'}`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Expandable Multi-Facet Filter Bar */}
        {showFilters && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 p-4 bg-white border border-[#E5E5E2] rounded-xl animate-panel-in">
            <label className="block">
              <span className="block text-[11px] font-medium text-[#757570] mb-1">Color</span>
              <select
                value={color}
                onChange={(e) => setColor(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
              >
                <option value="All">All colors</option>
                {availableColors.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-[#757570] mb-1">Season</span>
              <select
                value={season}
                onChange={(e) => setSeason(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
              >
                <option value="All">All seasons</option>
                {SEASONS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-[#757570] mb-1">Style</span>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
              >
                <option value="All">All styles</option>
                {(availableStyles.length > 0 ? availableStyles : STYLES).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="block text-[11px] font-medium text-[#757570] mb-1">Occasion</span>
              <select
                value={occasion}
                onChange={(e) => setOccasion(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
              >
                <option value="All">All occasions</option>
                {OCCASIONS.map((o) => (
                  <option key={o} value={o}>{o}</option>
                ))}
              </select>
            </label>

            <label className="block col-span-2 sm:col-span-1">
              <span className="block text-[11px] font-medium text-[#757570] mb-1">Brand</span>
              <select
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
              >
                <option value="All">All brands</option>
                {availableBrands.map((b) => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </label>
          </div>
        )}

        {/* Result count & reset */}
        {items.length > 0 && (
          <div className="flex items-center justify-between text-xs text-[#757570]">
            <span className="tabular-nums">
              Showing {filteredItems.length} of {items.length} piece{items.length === 1 ? '' : 's'}
            </span>
            {hasAnyFilter && (
              <button
                type="button"
                onClick={clearFilters}
                className="font-medium text-[#141413] underline underline-offset-4 hover:text-[#6B2737]"
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      {/* Empty Wardrobe State */}
      {items.length === 0 ? (
        <div className="bg-white border border-[#E5E5E2] rounded-xl py-20 px-6 text-center max-w-xl mx-auto">
          <Upload className="w-8 h-8 text-[#757570] stroke-[1.25] mx-auto mb-4" />
          <h2 className="font-editorial text-3xl font-medium text-[#141413] mb-2">
            Your closet is waiting
          </h2>
          <p className="text-sm text-[#5C5C58] leading-relaxed mb-6">
            Upload photographs of your tops, bottoms, shoes, outerwear, bags, and jewelry. Everything saves privately in your browser for free.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenBulkImport}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              Bulk Import with AI
            </button>
            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#141413] bg-white border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] transition-colors"
            >
              <Plus className="w-4 h-4" />
              Upload Photos
            </button>
          </div>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white border border-[#E5E5E2] rounded-xl py-16 px-6 text-center">
          <p className="font-editorial text-2xl text-[#141413] mb-1.5">No matching pieces</p>
          <p className="text-sm text-[#757570] mb-5">Try adjusting your search or clearing active filters.</p>
          <button
            type="button"
            onClick={clearFilters}
            className="px-4 py-2 text-xs font-medium text-[#141413] border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] transition-colors"
          >
            Reset all filters
          </button>
        </div>
      ) : (
        /* Editorial Clothing Grid — zero pill enclosures */
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-x-5 gap-y-8">
          {filteredItems.map((item) => {
            const swatch = COLOR_SWATCHES[item.color];
            return (
              <article key={item.id} className="group flex flex-col">
                <div className="relative rounded-xl overflow-hidden bg-[#F0F0EE] aspect-[3/4]">
                  <button
                    type="button"
                    onClick={() => onSelectItem(item)}
                    className="w-full h-full block text-left"
                    aria-label={`Inspect ${item.name}`}
                  >
                    <GarmentImage
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-full h-full"
                      imgClassName="group-hover:scale-[1.03]"
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(item.id)}
                    className={`absolute top-2.5 right-2.5 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full bg-white/85 backdrop-blur-sm transition-colors ${
                      item.favorite
                        ? 'text-[#6B2737]'
                        : 'text-[#5C5C58] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-[#141413]'
                    }`}
                    aria-label={item.favorite ? `Remove ${item.name} from favorites` : `Favorite ${item.name}`}
                  >
                    <Heart className={`w-4 h-4 ${item.favorite ? 'fill-current' : ''}`} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectItem(item)}
                  className="pt-3 text-left flex-1 flex flex-col"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#757570]">
                    <span>{item.category}</span>
                    {swatch && (
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="w-2 h-2 rounded-full border border-black/15"
                          style={{ backgroundColor: swatch }}
                          aria-hidden="true"
                        />
                        {item.color}
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-medium text-[#141413] mt-1 leading-snug line-clamp-1 group-hover:underline underline-offset-4">
                    {item.name}
                  </h3>
                  <p className="text-xs text-[#757570] mt-0.5 line-clamp-1">
                    {item.style}
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    {item.seasons.slice(0, 2).join(', ')}
                    {item.brand && item.brand !== 'Sample Piece' && (
                      <>
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        {item.brand}
                      </>
                    )}
                  </p>
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
