import { useState, useEffect, useRef } from 'react';
import { X, Heart, Trash2, Layers, MessageSquare, Palette, Loader2, Check, ImagePlus } from 'lucide-react';
import {
  CATEGORIES,
  COLORS,
  FORMALITIES,
  OCCASIONS,
  PATTERNS,
  SEASONS,
  STYLES,
  type ClothingCategory,
  type ClothingItem,
  type Formality,
  type Occasion,
  type Season,
} from '../types/wardrobe';
import { GarmentImage } from './GarmentImage';
import { compressImageFile } from '../lib/imageUtils';
import {
  workerAnalyzeColorPattern,
  type AIConnectionConfig,
  type ColorPatternAnalysisResult,
} from '../lib/aiWorkerClient';

interface ItemDetailModalProps {
  item: ClothingItem | null;
  wearCount: number;
  outfitCount: number;
  aiConfig: AIConnectionConfig | null;
  onOpenAIConnection: () => void;
  onClose: () => void;
  onUpdate: (updated: ClothingItem) => void;
  onDelete: (itemId: string) => void;
  onAddToBuilder: (item: ClothingItem) => void;
  onStyleWithAI: (item: ClothingItem) => void;
}

export function ItemDetailModal({
  item,
  wearCount,
  outfitCount,
  aiConfig,
  onOpenAIConnection,
  onClose,
  onUpdate,
  onDelete,
  onAddToBuilder,
  onStyleWithAI,
}: ItemDetailModalProps) {
  const [draft, setDraft] = useState<ClothingItem | null>(item);
  const [editing, setEditing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [colorReport, setColorReport] = useState<ColorPatternAnalysisResult | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDraft(item);
    setEditing(false);
    setColorReport(null);
    setAnalysisError(null);
  }, [item]);

  if (!item || !draft) return null;

  const handlePhotoChange = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAnalysisError('Please pick a JPG, PNG, or WebP image file.');
      return;
    }
    setAnalysisError(null);
    try {
      const compressed = await compressImageFile(file, 900, 0.82);
      onUpdate({ ...item, imageUrl: compressed });
      setDraft((prev) => (prev ? { ...prev, imageUrl: compressed } : prev));
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Could not load that photo.');
    }
  };

  const handleAnalyzeColorPattern = async () => {
    if (!item.imageUrl) {
      setAnalysisError('Add a photo to this item first to analyze its color and pattern.');
      return;
    }
    if (!aiConfig) {
      onOpenAIConnection();
      return;
    }
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const result = await workerAnalyzeColorPattern(aiConfig, item.imageUrl);
      setColorReport(result);
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Unable to analyze color and pattern.');
    } finally {
      setAnalyzing(false);
    }
  };

  const applyColorAnalysis = () => {
    if (!colorReport) return;
    const validColor = COLORS.includes(colorReport.primaryColor as (typeof COLORS)[number])
      ? colorReport.primaryColor
      : item.color;
    onUpdate({
      ...item,
      color: validColor,
      pattern: colorReport.pattern || item.pattern,
      notes: colorReport.summary ? [item.notes, colorReport.summary].filter(Boolean).join(' ') : item.notes,
    });
    setColorReport(null);
  };

  const toggleSeason = (season: Season) => {
    const exists = draft.seasons.includes(season);
    setDraft({
      ...draft,
      seasons: exists ? draft.seasons.filter((s) => s !== season) : [...draft.seasons, season],
    });
  };

  const toggleOccasion = (occasion: Occasion) => {
    const exists = draft.occasions.includes(occasion);
    setDraft({
      ...draft,
      occasions: exists ? draft.occasions.filter((o) => o !== occasion) : [...draft.occasions, occasion],
    });
  };

  const handleSave = () => {
    onUpdate({
      ...draft,
      name: draft.name.trim() || item.name,
      brand: draft.brand.trim(),
      size: draft.size?.trim() || undefined,
      material: draft.material.trim() || 'Unknown',
      seasons: draft.seasons.length > 0 ? draft.seasons : ['Spring', 'Fall'],
      occasions: draft.occasions.length > 0 ? draft.occasions : ['Casual'],
    });
    setEditing(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#141413]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="item-detail-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-3xl max-h-[92vh] bg-white rounded-t-2xl sm:rounded-xl border border-[#E5E5E2] flex flex-col overflow-hidden animate-panel-in shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#E5E5E2] shrink-0">
          <span className="text-xs text-[#757570]">
            {item.category}
            <span aria-hidden="true" className="mx-1.5">·</span>
            {item.isSample ? 'Sample piece' : 'My wardrobe'}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdate({ ...item, favorite: !item.favorite })}
              className={`min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border transition-colors ${
                item.favorite
                  ? 'border-[#6B2737] text-[#6B2737] bg-[#FDF2F4]'
                  : 'border-[#E5E5E2] text-[#5C5C58] hover:text-[#141413]'
              }`}
              aria-label={item.favorite ? 'Remove from favorites' : 'Save to favorites'}
            >
              <Heart className={`w-4 h-4 ${item.favorite ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#757570] hover:text-[#141413] rounded-lg hover:bg-[#F0F0EE] transition-colors"
              aria-label="Close item details"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] gap-6 items-start">
            <div className="space-y-4">
              <GarmentImage
                src={item.imageUrl}
                alt={item.name}
                className="aspect-[3/4] rounded-xl w-full"
              />
              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  void handlePhotoChange(e.target.files?.[0] || null);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="w-full py-2 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#5C5C58] bg-white border border-[#E5E5E2] rounded-lg hover:text-[#141413] hover:border-[#141413] transition-colors"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                {item.imageUrl ? 'Replace photo' : 'Add photo'}
              </button>
              <div className="grid grid-cols-2 gap-3 text-center pt-1">
                <div className="py-2.5 bg-[#F8F8F7] rounded-lg">
                  <div className="text-lg font-semibold text-[#141413] tabular-nums">{outfitCount}</div>
                  <div className="text-[11px] text-[#757570]">Saved outfits</div>
                </div>
                <div className="py-2.5 bg-[#F8F8F7] rounded-lg">
                  <div className="text-lg font-semibold text-[#141413] tabular-nums">{wearCount}</div>
                  <div className="text-[11px] text-[#757570]">Times worn</div>
                </div>
              </div>
            </div>

            {!editing ? (
              <div className="space-y-6">
                <div>
                  <h2 id="item-detail-title" className="font-editorial text-3xl font-medium text-[#141413] leading-tight">
                    {item.name}
                  </h2>
                  <p className="text-sm text-[#5C5C58] mt-1.5">
                    {item.color}
                    {item.secondaryColors && item.secondaryColors.length > 0 && (
                      <span className="text-[#757570]"> ({item.secondaryColors.join(', ')})</span>
                    )}
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    {item.pattern}
                    <span aria-hidden="true" className="mx-1.5">·</span>
                    {item.style}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm border-t border-b border-[#E5E5E2] py-5">
                  <div>
                    <dt className="text-xs text-[#757570] mb-0.5">Material</dt>
                    <dd className="text-[#141413] font-medium">{item.material || 'Unknown'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#757570] mb-0.5">Formality</dt>
                    <dd className="text-[#141413] font-medium">{item.formality}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#757570] mb-0.5">Brand</dt>
                    <dd className="text-[#141413] font-medium">{item.brand || 'Unbranded'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#757570] mb-0.5">Size</dt>
                    <dd className="text-[#141413] font-medium">{item.size || 'Not set'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#757570] mb-0.5">Seasons</dt>
                    <dd className="text-[#141413] font-medium">{item.seasons.join(', ')}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#757570] mb-0.5">Occasions</dt>
                    <dd className="text-[#141413] font-medium">{item.occasions.join(', ')}</dd>
                  </div>
                  {item.notes && (
                    <div className="col-span-2">
                      <dt className="text-xs text-[#757570] mb-0.5">Notes</dt>
                      <dd className="text-[#5C5C58] leading-relaxed">{item.notes}</dd>
                    </div>
                  )}
                </dl>

                {analysisError && (
                  <p className="text-xs text-[#6B2737] bg-[#FDF2F4] border border-[#EBCAD1] rounded-lg px-3 py-2">
                    {analysisError}
                  </p>
                )}

                {colorReport && (
                  <div className="bg-[#F8F8F7] border border-[#E5E5E2] rounded-xl p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#141413]">Color &amp; Pattern Analysis</span>
                      <button
                        type="button"
                        onClick={applyColorAnalysis}
                        className="inline-flex items-center gap-1 font-medium text-[#141413] underline underline-offset-4 hover:text-[#6B2737]"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Apply to item
                      </button>
                    </div>
                    <p className="text-[#5C5C58]">
                      Primary: <strong className="text-[#141413]">{colorReport.primaryColor}</strong> ({colorReport.undertone} undertone)
                      {colorReport.secondaryColors.length > 0 && ` · Accents: ${colorReport.secondaryColors.join(', ')}`}
                    </p>
                    <p className="text-[#5C5C58]">
                      Pattern: <strong className="text-[#141413]">{colorReport.pattern}</strong> · Texture: {colorReport.texture}
                    </p>
                    {colorReport.pairingColors.length > 0 && (
                      <p className="text-[#5C5C58]">Pairs well with: {colorReport.pairingColors.join(', ')}</p>
                    )}
                    {colorReport.summary && <p className="text-[#5C5C58] leading-relaxed pt-1">{colorReport.summary}</p>}
                  </div>
                )}

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onStyleWithAI(item);
                      onClose();
                    }}
                    className="w-full py-2.5 px-4 flex items-center justify-center gap-2 text-sm font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" />
                    Style this piece
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onAddToBuilder(item);
                      onClose();
                    }}
                    className="w-full py-2.5 px-4 flex items-center justify-center gap-2 text-sm font-medium text-[#141413] bg-white border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] transition-colors"
                  >
                    <Layers className="w-4 h-4" />
                    Open in Outfit Builder
                  </button>
                  <button
                    type="button"
                    disabled={analyzing || !item.imageUrl}
                    onClick={() => void handleAnalyzeColorPattern()}
                    className="w-full py-2 px-4 flex items-center justify-center gap-2 text-xs font-medium text-[#5C5C58] bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg hover:text-[#141413] hover:border-[#141413] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {analyzing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Palette className="w-3.5 h-3.5" />
                    )}
                    {!item.imageUrl
                      ? 'Add a photo to analyze color & pattern'
                      : aiConfig
                        ? 'Analyze color & pattern (AI)'
                        : 'Connect AI for color & pattern analysis'}
                  </button>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="text-sm font-medium text-[#141413] underline underline-offset-4 hover:text-[#6B2737] transition-colors"
                  >
                    Edit details
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(item.id)}
                    className="flex items-center gap-1.5 text-sm text-[#757570] hover:text-[#6B2737] transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete item
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <h2 id="item-detail-title" className="font-editorial text-2xl font-medium text-[#141413]">
                  Edit Item Details
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <label className="block sm:col-span-2">
                    <span className="block text-xs font-medium text-[#5C5C58] mb-1">Name</span>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[#5C5C58] mb-1">Category</span>
                    <select
                      value={draft.category}
                      onChange={(e) => setDraft({ ...draft, category: e.target.value as ClothingCategory })}
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[#5C5C58] mb-1">Color</span>
                    <select
                      value={draft.color}
                      onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                    >
                      {COLORS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[#5C5C58] mb-1">Pattern</span>
                    <select
                      value={draft.pattern}
                      onChange={(e) => setDraft({ ...draft, pattern: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                    >
                      {PATTERNS.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[#5C5C58] mb-1">Material</span>
                    <input
                      type="text"
                      value={draft.material}
                      onChange={(e) => setDraft({ ...draft, material: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[#5C5C58] mb-1">Style</span>
                    <select
                      value={draft.style}
                      onChange={(e) => setDraft({ ...draft, style: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                    >
                      {STYLES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[#5C5C58] mb-1">Formality</span>
                    <select
                      value={draft.formality}
                      onChange={(e) => setDraft({ ...draft, formality: e.target.value as Formality })}
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                    >
                      {FORMALITIES.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[#5C5C58] mb-1">Brand</span>
                    <input
                      type="text"
                      value={draft.brand}
                      onChange={(e) => setDraft({ ...draft, brand: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs font-medium text-[#5C5C58] mb-1">Size</span>
                    <input
                      type="text"
                      value={draft.size || ''}
                      onChange={(e) => setDraft({ ...draft, size: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                      placeholder="e.g., M, 8, 32x30"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="block text-xs font-medium text-[#5C5C58] mb-1">Notes</span>
                    <textarea
                      rows={2}
                      value={draft.notes || ''}
                      onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none resize-none"
                      placeholder="Fit notes, care instructions, favorite pairings..."
                    />
                  </label>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#5C5C58] mb-1.5">Seasons</span>
                  <div className="flex flex-wrap gap-1.5">
                    {SEASONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggleSeason(s)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                          draft.seasons.includes(s)
                            ? 'bg-[#141413] text-white border-[#141413]'
                            : 'bg-white text-[#5C5C58] border-[#E5E5E2]'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#5C5C58] mb-1.5">Occasions</span>
                  <div className="flex flex-wrap gap-1.5">
                    {OCCASIONS.map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => toggleOccasion(o)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                          draft.occasions.includes(o)
                            ? 'bg-[#141413] text-white border-[#141413]'
                            : 'bg-white text-[#5C5C58] border-[#E5E5E2]'
                        }`}
                      >
                        {o}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E5E5E2]">
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(item);
                      setEditing(false);
                    }}
                    className="px-4 py-2 text-sm font-medium text-[#141413] border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="px-4 py-2 text-sm font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] transition-colors"
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
