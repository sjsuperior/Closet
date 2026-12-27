import { useMemo, useState } from 'react';
import { Heart, Plus, Trash2, Edit3, Check, X, FolderOpen } from 'lucide-react';
import {
  generateId,
  getAllItemIdsFromOutfit,
  type ClothingItem,
  type Outfit,
  type OutfitCollection,
} from '../types/wardrobe';
import { OutfitCollage } from '../components/OutfitCollage';
import { GarmentImage } from '../components/GarmentImage';

interface CollectionsViewProps {
  items: ClothingItem[];
  outfits: Outfit[];
  collections: OutfitCollection[];
  onCreateCollection: (col: OutfitCollection) => void;
  onUpdateCollection: (col: OutfitCollection) => void;
  onDeleteCollection: (colId: string) => void;
  onToggleOutfitInCollection: (outfitId: string, colId: string) => void;
  onToggleFavoriteOutfit: (outfitId: string) => void;
  onOpenOutfitInBuilder: (outfit: Outfit) => void;
  onSelectItem: (item: ClothingItem) => void;
}

export function CollectionsView({
  items,
  outfits,
  collections,
  onCreateCollection,
  onUpdateCollection,
  onDeleteCollection,
  onToggleOutfitInCollection,
  onToggleFavoriteOutfit,
  onOpenOutfitInBuilder,
  onSelectItem,
}: CollectionsViewProps) {
  const [tab, setTab] = useState<'favorites' | 'collections'>('favorites');
  const [activeCollectionId, setActiveCollectionId] = useState<string | null>(
    collections[0]?.id || null
  );
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingCol, setEditingCol] = useState<OutfitCollection | null>(null);

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const favoriteOutfits = outfits.filter((o) => o.favorite);
  const favoriteItems = items.filter((i) => i.favorite);

  const activeCollection = collections.find((c) => c.id === activeCollectionId) || collections[0] || null;

  const handleCreate = () => {
    const trimmed = newName.trim();
    if (!trimmed) return;
    const created: OutfitCollection = {
      id: generateId('col'),
      name: trimmed,
      description: newDesc.trim(),
      createdAt: new Date().toISOString(),
    };
    onCreateCollection(created);
    setActiveCollectionId(created.id);
    setNewName('');
    setNewDesc('');
    setShowCreateForm(false);
  };

  const handleSaveEdit = () => {
    if (!editingCol || !editingCol.name.trim()) return;
    onUpdateCollection({
      ...editingCol,
      name: editingCol.name.trim(),
      description: editingCol.description.trim(),
    });
    setEditingCol(null);
  };

  return (
    <div className="space-y-6 animate-panel-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F0F0EE] rounded-lg">
          <button
            type="button"
            onClick={() => setTab('favorites')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors tabular-nums ${
              tab === 'favorites'
                ? 'bg-white text-[#141413] shadow-sm'
                : 'text-[#5C5C58] hover:text-[#141413]'
            }`}
          >
            Favorites ({favoriteOutfits.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('collections')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors tabular-nums ${
              tab === 'collections'
                ? 'bg-white text-[#141413] shadow-sm'
                : 'text-[#5C5C58] hover:text-[#141413]'
            }`}
          >
            Collections ({collections.length})
          </button>
        </div>

        {tab === 'collections' && (
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            New Collection
          </button>
        )}
      </div>

      {tab === 'favorites' ? (
        <div className="space-y-10">
          {/* Favorite Outfits */}
          <section className="space-y-4">
            <h2 className="font-editorial text-2xl font-medium text-[#141413]">Favorite Outfits</h2>
            {favoriteOutfits.length === 0 ? (
              <div className="bg-white border border-[#E5E5E2] rounded-xl py-12 px-6 text-center text-sm text-[#757570]">
                Tap the heart icon on any saved outfit to bookmark it here.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {favoriteOutfits.map((outfit) => {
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
                            <h3 className="font-editorial text-xl font-medium text-[#141413] mt-0.5">
                              {outfit.name}
                            </h3>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleFavoriteOutfit(outfit.id)}
                            className="p-1.5 text-[#6B2737] hover:opacity-75"
                            aria-label="Remove favorite"
                          >
                            <Heart className="w-4 h-4 fill-current" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => onOpenOutfitInBuilder(outfit)}
                          className="mt-4 w-full py-2 text-xs font-medium text-[#141413] border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] transition-colors"
                        >
                          Open in Builder
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* Favorite Individual Pieces */}
          {favoriteItems.length > 0 && (
            <section className="space-y-4">
              <h2 className="font-editorial text-2xl font-medium text-[#141413]">Favorite Pieces</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                {favoriteItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectItem(item)}
                    className="text-left group"
                  >
                    <GarmentImage
                      src={item.imageUrl}
                      alt={item.name}
                      className="aspect-[3/4] rounded-xl w-full"
                      imgClassName="group-hover:scale-[1.03]"
                    />
                    <p className="text-xs font-medium text-[#141413] mt-2 line-clamp-1">{item.name}</p>
                    <p className="text-[11px] text-[#757570]">{item.category}</p>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {/* Create Collection Inline Card */}
          {showCreateForm && (
            <div className="bg-white border border-[#E5E5E2] rounded-xl p-5 max-w-xl space-y-3 animate-panel-in">
              <h3 className="font-editorial text-xl font-medium text-[#141413]">Create Custom Collection</h3>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Collection name (e.g., Spring Travel, Date Night)"
                className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
              />
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Short description (optional)"
                className="w-full px-3 py-2 text-xs border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
              />
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className="px-3.5 py-1.5 text-xs font-medium text-[#5C5C58] border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleCreate}
                  disabled={!newName.trim()}
                  className="px-4 py-1.5 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] disabled:opacity-40"
                >
                  Create
                </button>
              </div>
            </div>
          )}

          {collections.length === 0 ? (
            <div className="bg-white border border-[#E5E5E2] rounded-xl py-16 px-6 text-center space-y-3">
              <FolderOpen className="w-7 h-7 text-[#757570] stroke-[1.25] mx-auto" />
              <p className="font-editorial text-2xl text-[#141413]">No collections yet</p>
              <p className="text-sm text-[#757570]">Group saved outfits by trip, mood, season, or occasion.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6 items-start">
              {/* Collection Sidebar List */}
              <div className="bg-white border border-[#E5E5E2] rounded-xl divide-y divide-[#F0F0EE] overflow-hidden">
                {collections.map((col) => {
                  const count = outfits.filter((o) => o.collectionIds.includes(col.id)).length;
                  const active = activeCollection?.id === col.id;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => {
                        setActiveCollectionId(col.id);
                        setEditingCol(null);
                      }}
                      className={`w-full text-left px-4 py-3.5 transition-colors flex items-center justify-between gap-2 ${
                        active ? 'bg-[#141413] text-white' : 'hover:bg-[#F8F8F7] text-[#141413]'
                      }`}
                    >
                      <span className="text-sm font-medium truncate">{col.name}</span>
                      <span className={`text-xs tabular-nums ${active ? 'text-white/75' : 'text-[#757570]'}`}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Collection Content */}
              {activeCollection && (
                <div className="bg-white border border-[#E5E5E2] rounded-xl p-5 space-y-5">
                  {editingCol?.id === activeCollection.id ? (
                    <div className="space-y-3 border-b border-[#E5E5E2] pb-4">
                      <input
                        type="text"
                        value={editingCol.name}
                        onChange={(e) => setEditingCol({ ...editingCol, name: e.target.value })}
                        className="w-full px-3 py-2 text-sm font-medium border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                      />
                      <input
                        type="text"
                        value={editingCol.description}
                        onChange={(e) => setEditingCol({ ...editingCol, description: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                        placeholder="Description"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleSaveEdit}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-[#141413] rounded-md"
                        >
                          <Check className="w-3.5 h-3.5" /> Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCol(null)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs text-[#5C5C58] border border-[#E5E5E2] rounded-md"
                        >
                          <X className="w-3.5 h-3.5" /> Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-4 border-b border-[#E5E5E2] pb-4">
                      <div>
                        <h3 className="font-editorial text-2xl font-medium text-[#141413]">
                          {activeCollection.name}
                        </h3>
                        {activeCollection.description && (
                          <p className="text-xs text-[#5C5C58] mt-1">{activeCollection.description}</p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingCol(activeCollection)}
                          className="p-2 text-[#5C5C58] hover:text-[#141413] rounded-md hover:bg-[#F0F0EE]"
                          aria-label="Edit collection"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteCollection(activeCollection.id)}
                          className="p-2 text-[#5C5C58] hover:text-[#6B2737] rounded-md hover:bg-[#FDF2F4]"
                          aria-label="Delete collection"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}

                  {outfits.length === 0 ? (
                    <p className="text-xs text-[#757570] py-6 text-center">
                      Save some outfits first to curate this collection.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      <p className="text-xs text-[#757570]">
                        Toggle which saved outfits belong in <span className="text-[#141413] font-medium">{activeCollection.name}</span>.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {outfits.map((outfit) => {
                          const included = outfit.collectionIds.includes(activeCollection.id);
                          const outfitItems = getAllItemIdsFromOutfit(outfit)
                            .map((id) => itemsById.get(id))
                            .filter((i): i is ClothingItem => Boolean(i));

                          return (
                            <div
                              key={outfit.id}
                              className={`border rounded-xl overflow-hidden transition-colors ${
                                included ? 'border-[#141413]' : 'border-[#E5E5E2] opacity-80'
                              }`}
                            >
                              <OutfitCollage items={outfitItems} className="aspect-[16/10] w-full" />
                              <div className="p-3 flex items-center justify-between gap-2 bg-white">
                                <div className="min-w-0">
                                  <h4 className="text-sm font-medium text-[#141413] truncate">{outfit.name}</h4>
                                  <p className="text-[11px] text-[#757570]">{outfit.occasion}</p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onToggleOutfitInCollection(outfit.id, activeCollection.id)}
                                  className={`px-3 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap transition-colors ${
                                    included
                                      ? 'bg-[#141413] text-white border-[#141413]'
                                      : 'bg-white text-[#141413] border-[#E5E5E2] hover:border-[#141413]'
                                  }`}
                                >
                                  {included ? 'Included' : 'Add'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
