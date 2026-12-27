import { useMemo, useState } from 'react';
import {
  X,
  Check,
  Heart,
  Trash2,
  MessageSquare,
  Calendar,
  Edit3,
  Plus,
  RotateCcw,
} from 'lucide-react';
import {
  OCCASIONS,
  SEASONS,
  getAllItemIdsFromOutfit,
  getSlotForCategory,
  generateId,
  type ClothingItem,
  type Occasion,
  type Outfit,
  type OutfitCollection,
  type OutfitSlot,
  type OutfitSlots,
  type Season,
} from '../types/wardrobe';
import { GarmentImage } from '../components/GarmentImage';
import { OutfitCollage } from '../components/OutfitCollage';

interface OutfitBuilderViewProps {
  items: ClothingItem[];
  outfits: Outfit[];
  collections: OutfitCollection[];
  draftSlots: OutfitSlots;
  editingOutfitId: string | null;
  onChangeDraftSlots: (slots: OutfitSlots) => void;
  onClearEditing: () => void;
  onSaveOutfit: (outfit: Outfit) => void;
  onLoadOutfitIntoBuilder: (outfit: Outfit) => void;
  onDeleteOutfit: (outfitId: string) => void;
  onToggleFavoriteOutfit: (outfitId: string) => void;
  onRefineWithAI: (itemIds: string[]) => void;
  onPlanOutfit: (outfitId: string) => void;
}

const SLOT_META: Array<{ key: OutfitSlot; label: string; hint: string }> = [
  { key: 'outerwear', label: 'Outerwear', hint: 'Blazers, coats, jackets' },
  { key: 'top', label: 'Tops', hint: 'Sweaters, shirts, dresses' },
  { key: 'bottom', label: 'Bottoms', hint: 'Jeans, trousers, skirts' },
  { key: 'shoes', label: 'Shoes', hint: 'Boots, sneakers, flats' },
  { key: 'accessories', label: 'Accessories', hint: 'Bags, jewelry, scarves' },
];

export function OutfitBuilderView({
  items,
  outfits,
  collections,
  draftSlots,
  editingOutfitId,
  onChangeDraftSlots,
  onClearEditing,
  onSaveOutfit,
  onLoadOutfitIntoBuilder,
  onDeleteOutfit,
  onToggleFavoriteOutfit,
  onRefineWithAI,
  onPlanOutfit,
}: OutfitBuilderViewProps) {
  const [subTab, setSubTab] = useState<'build' | 'saved'>('build');
  const [activeSlot, setActiveSlot] = useState<OutfitSlot>('top');
  const [pickerSearch, setPickerSearch] = useState('');

  const editingOutfit = editingOutfitId ? outfits.find((o) => o.id === editingOutfitId) : undefined;

  const [name, setName] = useState(editingOutfit?.name || '');
  const [occasion, setOccasion] = useState<Occasion>(editingOutfit?.occasion || 'Casual');
  const [season, setSeason] = useState<Season | 'All Season'>(editingOutfit?.season || 'All Season');
  const [notes, setNotes] = useState(editingOutfit?.notes || '');
  const [selectedCollections, setSelectedCollections] = useState<string[]>(
    editingOutfit?.collectionIds || []
  );
  const [favorite, setFavorite] = useState(Boolean(editingOutfit?.favorite));
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  // Sync metadata when loading a saved outfit into the builder
  const handleEditExisting = (outfit: Outfit) => {
    onLoadOutfitIntoBuilder(outfit);
    setName(outfit.name);
    setOccasion(outfit.occasion);
    setSeason(outfit.season);
    setNotes(outfit.notes || '');
    setSelectedCollections(outfit.collectionIds || []);
    setFavorite(Boolean(outfit.favorite));
    setSubTab('build');
  };

  const pickerItems = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return items.filter((item) => {
      if (getSlotForCategory(item.category) !== activeSlot) return false;
      if (q) {
        return `${item.name} ${item.color} ${item.style} ${item.brand}`.toLowerCase().includes(q);
      }
      return true;
    });
  }, [items, activeSlot, pickerSearch]);

  const selectedItemsList = useMemo(() => {
    const ids: string[] = [];
    if (draftSlots.outerwear) ids.push(draftSlots.outerwear);
    if (draftSlots.top) ids.push(draftSlots.top);
    if (draftSlots.bottom) ids.push(draftSlots.bottom);
    if (draftSlots.shoes) ids.push(draftSlots.shoes);
    ids.push(...draftSlots.accessories);
    return Array.from(new Set(ids))
      .map((id) => itemsById.get(id))
      .filter((i): i is ClothingItem => Boolean(i));
  }, [draftSlots, itemsById]);

  const handleSelectItemForSlot = (item: ClothingItem) => {
    const slot = getSlotForCategory(item.category);
    if (slot === 'accessories') {
      const exists = draftSlots.accessories.includes(item.id);
      onChangeDraftSlots({
        ...draftSlots,
        accessories: exists
          ? draftSlots.accessories.filter((id) => id !== item.id)
          : [...draftSlots.accessories, item.id],
      });
    } else {
      const isSame = draftSlots[slot] === item.id;
      onChangeDraftSlots({
        ...draftSlots,
        [slot]: isSame ? undefined : item.id,
      });
    }
  };

  const handleClearSlot = (slot: OutfitSlot, accessoryId?: string) => {
    if (slot === 'accessories') {
      onChangeDraftSlots({
        ...draftSlots,
        accessories: accessoryId
          ? draftSlots.accessories.filter((id) => id !== accessoryId)
          : [],
      });
    } else {
      onChangeDraftSlots({ ...draftSlots, [slot]: undefined });
    }
  };

  const handleResetBuilder = () => {
    onChangeDraftSlots({ accessories: [] });
    onClearEditing();
    setName('');
    setNotes('');
    setOccasion('Casual');
    setSeason('All Season');
    setSelectedCollections([]);
    setFavorite(false);
    setSaveFeedback(null);
  };

  const handleSave = () => {
    if (selectedItemsList.length === 0) return;
    const now = new Date().toISOString();
    const outfit: Outfit = {
      id: editingOutfitId || generateId('outfit'),
      name: name.trim() || `${occasion} Look`,
      slots: {
        outerwear: draftSlots.outerwear,
        top: draftSlots.top,
        bottom: draftSlots.bottom,
        shoes: draftSlots.shoes,
        accessories: draftSlots.accessories,
      },
      season,
      occasion,
      notes: notes.trim(),
      favorite,
      collectionIds: selectedCollections,
      createdAt: editingOutfit?.createdAt || now,
      updatedAt: now,
    };
    onSaveOutfit(outfit);
    setSaveFeedback(editingOutfitId ? 'Outfit updated' : 'Outfit saved');
    setTimeout(() => setSaveFeedback(null), 2400);
    if (!editingOutfitId) {
      onClearEditing();
    }
  };

  const isSelected = (item: ClothingItem) => {
    const slot = getSlotForCategory(item.category);
    if (slot === 'accessories') return draftSlots.accessories.includes(item.id);
    return draftSlots[slot] === item.id;
  };

  return (
    <div className="space-y-6 animate-panel-in">
      {/* Segmented switcher */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F0F0EE] rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('build')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              subTab === 'build'
                ? 'bg-white text-[#141413] shadow-sm'
                : 'text-[#5C5C58] hover:text-[#141413]'
            }`}
          >
            Visual Builder
          </button>
          <button
            type="button"
            onClick={() => setSubTab('saved')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap tabular-nums ${
              subTab === 'saved'
                ? 'bg-white text-[#141413] shadow-sm'
                : 'text-[#5C5C58] hover:text-[#141413]'
            }`}
          >
            Saved Outfits ({outfits.length})
          </button>
        </div>

        {subTab === 'build' && selectedItemsList.length > 0 && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onRefineWithAI(selectedItemsList.map((i) => i.id))}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#141413] underline underline-offset-4 hover:text-[#6B2737] transition-colors whitespace-nowrap"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Refine with Stylist
            </button>
            <button
              type="button"
              onClick={handleResetBuilder}
              className="inline-flex items-center gap-1 text-xs text-[#757570] hover:text-[#141413] transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear board
            </button>
          </div>
        )}
      </div>

      {subTab === 'build' ? (
        <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-8 items-start">
          {/* LEFT: Outfit Board organized into required 5 slots */}
          <div className="space-y-5">
            <div className="bg-white border border-[#E5E5E2] rounded-xl p-5 space-y-5">
              <div className="flex items-center justify-between border-b border-[#E5E5E2] pb-3">
                <div>
                  <h2 className="font-editorial text-2xl font-medium text-[#141413]">
                    {editingOutfitId ? 'Editing Outfit' : 'Outfit Canvas'}
                  </h2>
                  <p className="text-xs text-[#757570] mt-0.5">
                    Select any slot below to choose or swap pieces from your closet.
                  </p>
                </div>
                <span className="text-xs text-[#757570] tabular-nums">
                  {selectedItemsList.length} piece{selectedItemsList.length === 1 ? '' : 's'}
                </span>
              </div>

              {/* 5 Structured Visual Slots */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {SLOT_META.map((slot) => {
                  const isActive = activeSlot === slot.key;
                  const slotItems: ClothingItem[] =
                    slot.key === 'accessories'
                      ? draftSlots.accessories
                          .map((id) => itemsById.get(id))
                          .filter((i): i is ClothingItem => Boolean(i))
                      : draftSlots[slot.key] && itemsById.get(draftSlots[slot.key]!)
                        ? [itemsById.get(draftSlots[slot.key]!)!]
                        : [];

                  return (
                    <div
                      key={slot.key}
                      className={`rounded-xl border transition-colors p-2.5 flex flex-col ${
                        slot.key === 'accessories' ? 'col-span-2 sm:col-span-2' : ''
                      } ${
                        isActive
                          ? 'border-[#141413] bg-[#F8F8F7]'
                          : 'border-[#E5E5E2] bg-white hover:border-[#C7C7C2]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveSlot(slot.key)}
                        className="flex items-center justify-between w-full text-left mb-2"
                      >
                        <span className="text-xs font-semibold text-[#141413]">{slot.label}</span>
                        <span className="text-[11px] text-[#757570]">
                          {slotItems.length > 0 ? 'Swap' : 'Choose'}
                        </span>
                      </button>

                      {slotItems.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => setActiveSlot(slot.key)}
                          className="flex-1 min-h-[120px] rounded-lg border border-dashed border-[#D1D1CC] flex flex-col items-center justify-center text-[#8C8C87] hover:text-[#141413] hover:border-[#141413] transition-colors px-2 text-center"
                        >
                          <Plus className="w-4 h-4 mb-1" />
                          <span className="text-[11px]">{slot.hint}</span>
                        </button>
                      ) : slot.key === 'accessories' ? (
                        <div className="flex flex-wrap gap-2">
                          {slotItems.map((acc) => (
                            <div key={acc.id} className="relative w-24 shrink-0 group">
                              <GarmentImage
                                src={acc.imageUrl}
                                alt={acc.name}
                                className="aspect-[3/4] rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={() => handleClearSlot('accessories', acc.id)}
                                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-white/90 text-[#141413] flex items-center justify-center shadow-sm hover:text-[#6B2737]"
                                aria-label={`Remove ${acc.name}`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                              <p className="text-[11px] text-[#5C5C58] mt-1 truncate">{acc.name}</p>
                            </div>
                          ))}
                          <button
                            type="button"
                            onClick={() => setActiveSlot('accessories')}
                            className="w-24 aspect-[3/4] rounded-lg border border-dashed border-[#D1D1CC] flex flex-col items-center justify-center text-[#757570] hover:text-[#141413] hover:border-[#141413] transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                            <span className="text-[10px] mt-1">Add more</span>
                          </button>
                        </div>
                      ) : (
                        <div className="relative group">
                          <button
                            type="button"
                            onClick={() => setActiveSlot(slot.key)}
                            className="w-full block text-left"
                          >
                            <GarmentImage
                              src={slotItems[0].imageUrl}
                              alt={slotItems[0].name}
                              className="aspect-[3/4] rounded-lg w-full"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleClearSlot(slot.key)}
                            className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-white/90 text-[#141413] flex items-center justify-center shadow-sm hover:text-[#6B2737]"
                            aria-label={`Remove ${slotItems[0].name}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                          <p className="text-xs font-medium text-[#141413] mt-1.5 line-clamp-1">
                            {slotItems[0].name}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Save Form */}
              <div className="border-t border-[#E5E5E2] pt-5 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block sm:col-span-2">
                    <span className="block text-xs font-medium text-[#5C5C58] mb-1">Outfit Name</span>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Sunday Coffee Layers"
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[#5C5C58] mb-1">Occasion</span>
                    <select
                      value={occasion}
                      onChange={(e) => setOccasion(e.target.value as Occasion)}
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none bg-white"
                    >
                      {OCCASIONS.map((o) => (
                        <option key={o} value={o}>{o}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[#5C5C58] mb-1">Season</span>
                    <select
                      value={season}
                      onChange={(e) => setSeason(e.target.value as Season | 'All Season')}
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none bg-white"
                    >
                      <option value="All Season">All Season</option>
                      {SEASONS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                </div>

                {collections.length > 0 && (
                  <div>
                    <span className="block text-xs font-medium text-[#5C5C58] mb-1.5">
                      Add to Collections
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {collections.map((col) => {
                        const active = selectedCollections.includes(col.id);
                        return (
                          <button
                            key={col.id}
                            type="button"
                            onClick={() =>
                              setSelectedCollections((prev) =>
                                active ? prev.filter((id) => id !== col.id) : [...prev, col.id]
                              )
                            }
                            className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                              active
                                ? 'bg-[#141413] text-white border-[#141413]'
                                : 'bg-white text-[#5C5C58] border-[#E5E5E2] hover:border-[#141413]'
                            }`}
                          >
                            {col.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <label className="block">
                  <span className="block text-xs font-medium text-[#5C5C58] mb-1">
                    Styling Notes <span className="text-[#8C8C87] font-normal">(optional)</span>
                  </span>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Half-tuck sweater, roll cuffs twice..."
                    className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none resize-none"
                  />
                </label>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setFavorite((f) => !f)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors ${
                      favorite
                        ? 'border-[#6B2737] text-[#6B2737] bg-[#FDF2F4]'
                        : 'border-[#E5E5E2] text-[#5C5C58] hover:border-[#141413]'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${favorite ? 'fill-current' : ''}`} />
                    {favorite ? 'Favorited' : 'Favorite'}
                  </button>

                  <div className="flex items-center gap-3">
                    {saveFeedback && (
                      <span className="flex items-center gap-1 text-xs text-[#3C6A4E]">
                        <Check className="w-3.5 h-3.5" />
                        {saveFeedback}
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={selectedItemsList.length === 0}
                      onClick={handleSave}
                      className="px-5 py-2 text-sm font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                    >
                      {editingOutfitId ? 'Update Outfit' : 'Save Outfit'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Wardrobe Slot Picker */}
          <div className="bg-white border border-[#E5E5E2] rounded-xl p-5 space-y-4 lg:sticky lg:top-6">
            <div>
              <h3 className="text-sm font-semibold text-[#141413]">
                Pick {SLOT_META.find((s) => s.key === activeSlot)?.label}
              </h3>
              <p className="text-xs text-[#757570] mt-0.5">
                Tap a piece to place or swap it on your outfit board.
              </p>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar pb-1">
              {SLOT_META.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setActiveSlot(s.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                    activeSlot === s.key
                      ? 'bg-[#141413] text-white'
                      : 'bg-[#F0F0EE] text-[#5C5C58] hover:text-[#141413]'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={pickerSearch}
              onChange={(e) => setPickerSearch(e.target.value)}
              placeholder={`Search ${activeSlot}...`}
              className="w-full px-3 py-2 text-xs bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
            />

            {pickerItems.length === 0 ? (
              <div className="py-12 text-center text-xs text-[#757570] border border-dashed border-[#E5E5E2] rounded-lg">
                No items in this category yet. Upload more photos from your Closet tab.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[540px] overflow-y-auto pr-1">
                {pickerItems.map((item) => {
                  const chosen = isSelected(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectItemForSlot(item)}
                      className={`text-left rounded-lg overflow-hidden border transition-all ${
                        chosen
                          ? 'border-[#141413] ring-1 ring-[#141413]'
                          : 'border-[#E5E5E2] hover:border-[#8C8C87]'
                      }`}
                    >
                      <div className="relative">
                        <GarmentImage
                          src={item.imageUrl}
                          alt={item.name}
                          className="aspect-[3/4] w-full"
                        />
                        {chosen && (
                          <div className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#141413] text-white flex items-center justify-center">
                            <Check className="w-3.5 h-3.5" />
                          </div>
                        )}
                      </div>
                      <div className="p-2 bg-white">
                        <p className="text-xs font-medium text-[#141413] truncate">{item.name}</p>
                        <p className="text-[11px] text-[#757570] truncate">{item.color}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : outfits.length === 0 ? (
        <div className="bg-white border border-[#E5E5E2] rounded-xl py-16 px-6 text-center">
          <p className="font-editorial text-2xl text-[#141413] mb-1.5">No saved outfits yet</p>
          <p className="text-sm text-[#757570] mb-5">Combine pieces on the Visual Builder or ask your AI Stylist.</p>
          <button
            type="button"
            onClick={() => setSubTab('build')}
            className="px-4 py-2 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28]"
          >
            Start Building
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {outfits.map((outfit) => {
            const outfitItems = getAllItemIdsFromOutfit(outfit)
              .map((id) => itemsById.get(id))
              .filter((i): i is ClothingItem => Boolean(i));

            return (
              <article
                key={outfit.id}
                className="bg-white border border-[#E5E5E2] rounded-xl overflow-hidden flex flex-col"
              >
                <OutfitCollage items={outfitItems} className="aspect-[4/3] w-full border-b border-[#E5E5E2]" />
                <div className="p-4 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-[#757570]">
                        {outfit.occasion}
                        <span aria-hidden="true" className="mx-1.5">·</span>
                        {outfit.season}
                      </p>
                      <h3 className="font-editorial text-xl font-medium text-[#141413] leading-snug mt-0.5">
                        {outfit.name}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleFavoriteOutfit(outfit.id)}
                      className={`p-1.5 rounded-md transition-colors ${
                        outfit.favorite ? 'text-[#6B2737]' : 'text-[#8C8C87] hover:text-[#141413]'
                      }`}
                      aria-label={outfit.favorite ? 'Remove favorite' : 'Favorite outfit'}
                    >
                      <Heart className={`w-4 h-4 ${outfit.favorite ? 'fill-current' : ''}`} />
                    </button>
                  </div>

                  {outfit.notes && (
                    <p className="text-xs text-[#5C5C58] mt-2 line-clamp-2 leading-relaxed">{outfit.notes}</p>
                  )}

                  <div className="mt-auto pt-4 flex items-center gap-2 border-t border-[#F0F0EE] mt-4">
                    <button
                      type="button"
                      onClick={() => handleEditExisting(outfit)}
                      className="flex-1 py-1.5 px-3 text-xs font-medium text-[#141413] border border-[#E5E5E2] rounded-md hover:bg-[#F0F0EE] inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onPlanOutfit(outfit.id)}
                      className="flex-1 py-1.5 px-3 text-xs font-medium text-[#141413] border border-[#E5E5E2] rounded-md hover:bg-[#F0F0EE] inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      Plan
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteOutfit(outfit.id)}
                      className="p-1.5 text-[#8C8C87] hover:text-[#6B2737] rounded-md transition-colors"
                      aria-label={`Delete ${outfit.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
