import { useRef, useState, type DragEvent } from 'react';
import { Upload, X, Loader2, Check, Trash2, AlertCircle, Wand2 } from 'lucide-react';
import {
  CATEGORIES,
  COLORS,
  FORMALITIES,
  OCCASIONS,
  PATTERNS,
  SEASONS,
  STYLES,
  generateId,
  type ClothingCategory,
  type ClothingItem,
  type Formality,
  type Occasion,
  type Season,
} from '../types/wardrobe';
import { compressImageFile } from '../lib/imageUtils';
import { analyzeClothingLocally } from '../lib/localAnalyzer';
import {
  workerIdentifyClothing,
  type AIConnectionConfig,
} from '../lib/aiWorkerClient';

interface DraftUploadItem {
  tempId: string;
  imageUrl: string;
  fileName: string;
  status: 'analyzing' | 'ready' | 'ai-loading' | 'ai-done';
  aiError?: string;
  name: string;
  category: ClothingCategory;
  color: string;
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

interface UploadModalProps {
  open: boolean;
  onClose: () => void;
  onSaveItems: (items: ClothingItem[]) => void;
  aiConfig: AIConnectionConfig | null;
  onOpenAIConnection: () => void;
}

export function UploadModal({
  open,
  onClose,
  onSaveItems,
  aiConfig,
  onOpenAIConnection,
}: UploadModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [drafts, setDrafts] = useState<DraftUploadItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  if (!open) return null;

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);

    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      setUploadError('Please select image files (JPG, PNG, or WebP).');
      return;
    }

    const newDrafts: DraftUploadItem[] = [];
    for (const file of files) {
      try {
        const compressed = await compressImageFile(file, 900, 0.82);
        const tempId = generateId('draft');
        newDrafts.push({
          tempId,
          imageUrl: compressed,
          fileName: file.name,
          status: 'analyzing',
          name: 'New Wardrobe Piece',
          category: 'Tops',
          color: 'Black',
          pattern: 'Solid',
          material: 'Unknown',
          style: 'Minimalist',
          seasons: ['Spring', 'Fall'],
          occasions: ['Casual'],
          formality: 'Casual',
          brand: '',
          size: '',
          notes: '',
        });
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'One of the photos could not be loaded.');
      }
    }

    if (newDrafts.length === 0) return;
    setDrafts((prev) => [...newDrafts, ...prev]);

    // Always run 100% free in-browser auto-tagging by default (never sends photos automatically)
    for (const draft of newDrafts) {
      const suggestion = await analyzeClothingLocally(draft.fileName, draft.imageUrl);
      setDrafts((prev) =>
        prev.map((d) =>
          d.tempId === draft.tempId
            ? {
                ...d,
                status: 'ready',
                name: suggestion.name,
                category: suggestion.category,
                color: suggestion.color,
                pattern: suggestion.pattern,
                material: suggestion.material,
                style: suggestion.style,
                seasons: suggestion.seasons,
                occasions: suggestion.occasions,
                formality: suggestion.formality,
              }
            : d
        )
      );
    }
  };

  // Explicit opt-in Qwen vision analysis for a single photo
  const identifyOneWithAI = async (draft: DraftUploadItem) => {
    if (!aiConfig) {
      onOpenAIConnection();
      return;
    }
    setDrafts((prev) =>
      prev.map((d) => (d.tempId === draft.tempId ? { ...d, status: 'ai-loading', aiError: undefined } : d))
    );
    try {
      const result = await workerIdentifyClothing(aiConfig, draft.imageUrl);
      setDrafts((prev) =>
        prev.map((d) =>
          d.tempId === draft.tempId
            ? {
                ...d,
                status: 'ai-done',
                aiError: undefined,
                name: result.name,
                category: result.category,
                color: result.color,
                pattern: result.pattern,
                material: result.material,
                style: result.style,
                seasons: result.seasons,
                occasions: result.occasions,
                formality: result.formality,
                brand: result.brand,
                notes: result.notes,
              }
            : d
        )
      );
    } catch (err) {
      setDrafts((prev) =>
        prev.map((d) =>
          d.tempId === draft.tempId
            ? {
                ...d,
                status: 'ready',
                aiError:
                  err instanceof Error
                    ? `${err.message} Kept local suggestions.`
                    : 'AI identification failed. Kept local suggestions.',
              }
            : d
        )
      );
    }
  };

  const updateDraft = (tempId: string, patch: Partial<DraftUploadItem>) => {
    setDrafts((prev) => prev.map((d) => (d.tempId === tempId ? { ...d, ...patch } : d)));
  };

  const toggleDraftSeason = (tempId: string, season: Season) => {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.tempId !== tempId) return d;
        const exists = d.seasons.includes(season);
        const next = exists ? d.seasons.filter((s) => s !== season) : [...d.seasons, season];
        return { ...d, seasons: next };
      })
    );
  };

  const toggleDraftOccasion = (tempId: string, occasion: Occasion) => {
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.tempId !== tempId) return d;
        const exists = d.occasions.includes(occasion);
        const next = exists ? d.occasions.filter((o) => o !== occasion) : [...d.occasions, occasion];
        return { ...d, occasions: next };
      })
    );
  };

  const removeDraft = (tempId: string) => {
    setDrafts((prev) => prev.filter((d) => d.tempId !== tempId));
  };

  const handleSaveAll = () => {
    if (drafts.length === 0) return;
    const itemsToSave: ClothingItem[] = drafts.map((d) => ({
      id: generateId('item'),
      name: d.name.trim() || 'Untitled Piece',
      category: d.category,
      color: d.color,
      pattern: d.pattern,
      material: d.material.trim() || 'Unknown',
      style: d.style,
      seasons: d.seasons.length > 0 ? d.seasons : ['Spring', 'Fall'],
      occasions: d.occasions.length > 0 ? d.occasions : ['Casual'],
      formality: d.formality,
      brand: d.brand.trim(),
      size: d.size.trim() || undefined,
      notes: d.notes.trim(),
      imageUrl: d.imageUrl,
      favorite: false,
      isSample: false,
      createdAt: new Date().toISOString(),
    }));
    onSaveItems(itemsToSave);
    setDrafts([]);
    setUploadError(null);
    onClose();
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void handleFiles(e.dataTransfer.files);
  };

  const handleClose = () => {
    setDrafts([]);
    setUploadError(null);
    onClose();
  };

  const anyBusy = drafts.some((d) => d.status === 'analyzing' || d.status === 'ai-loading');

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#141413]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
      onClick={handleClose}
    >
      <div
        className="w-full sm:max-w-4xl max-h-[92vh] bg-white rounded-t-2xl sm:rounded-xl border border-[#E5E5E2] flex flex-col overflow-hidden animate-panel-in shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#E5E5E2] shrink-0">
          <div>
            <h2 id="upload-modal-title" className="font-editorial text-2xl font-medium text-[#141413]">
              Add to Your Closet
            </h2>
            <p className="text-xs text-[#757570] mt-0.5">
              Photos auto-fill locally for free. Nothing is sent to GroqCloud unless you click &ldquo;Identify with AI&rdquo;.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#757570] hover:text-[#141413] rounded-lg hover:bg-[#F0F0EE] transition-colors"
            aria-label="Close upload dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={onDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer border border-dashed rounded-xl px-6 py-8 text-center transition-colors ${
              isDragging
                ? 'border-[#141413] bg-[#F0F0EE]'
                : 'border-[#D1D1CC] bg-[#F8F8F7] hover:border-[#141413] hover:bg-[#F2F2F0]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <Upload className="w-6 h-6 text-[#5C5C58] stroke-[1.5] mx-auto mb-2.5" />
            <p className="text-sm font-medium text-[#141413]">
              Select clothing, shoe, bag, or accessory photos
            </p>
            <p className="text-xs text-[#757570] mt-1">
              Drag &amp; drop multiple images or click to browse · Resized automatically for fast IndexedDB storage
            </p>
          </div>

          {uploadError && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#FDF2F4] border border-[#EBCAD1] text-xs text-[#6B2737]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          {drafts.length > 0 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E5E2] pb-2">
                <h3 className="text-sm font-semibold text-[#141413] tabular-nums">
                  Review Items ({drafts.length})
                </h3>
                {anyBusy && (
                  <span className="flex items-center gap-1.5 text-xs text-[#5C5C58]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Processing photo...
                  </span>
                )}
              </div>

              {drafts.map((draft) => (
                <div
                  key={draft.tempId}
                  className="grid grid-cols-1 md:grid-cols-[190px_1fr] gap-5 pb-6 border-b border-[#E5E5E2] last:border-b-0 last:pb-0"
                >
                  <div className="space-y-2.5">
                    <div className="aspect-[3/4] rounded-lg overflow-hidden bg-[#F0F0EE] relative">
                      <img
                        src={draft.imageUrl}
                        alt={draft.name}
                        className="w-full h-full object-cover"
                      />
                      {(draft.status === 'analyzing' || draft.status === 'ai-loading') && (
                        <div className="absolute inset-0 bg-[#141413]/50 flex flex-col items-center justify-center text-white text-xs gap-1.5 px-3 text-center">
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>{draft.status === 'ai-loading' ? 'Asking Qwen Vision...' : 'Reading color...'}</span>
                        </div>
                      )}
                    </div>

                    {/* Explicit opt-in AI identification button */}
                    <button
                      type="button"
                      disabled={draft.status === 'ai-loading' || draft.status === 'analyzing'}
                      onClick={() => void identifyOneWithAI(draft)}
                      className="w-full py-1.5 px-3 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#141413] bg-white border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] disabled:opacity-40 transition-colors"
                    >
                      <Wand2 className="w-3.5 h-3.5" />
                      {aiConfig ? 'Identify with AI' : 'Connect AI to Tag'}
                    </button>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      {draft.status === 'ai-done' ? (
                        <span className="flex items-center gap-1 text-[#3C6A4E]">
                          <Check className="w-3.5 h-3.5" />
                          AI filled
                        </span>
                      ) : draft.status === 'ready' ? (
                        <span className="text-[#757570]">Local fill</span>
                      ) : (
                        <span />
                      )}
                      <button
                        type="button"
                        onClick={() => removeDraft(draft.tempId)}
                        className="ml-auto flex items-center gap-1 text-[#757570] hover:text-[#6B2737] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {draft.aiError && (
                      <div className="text-xs text-[#6B2737] bg-[#FDF2F4] border border-[#EBCAD1] rounded-lg px-3 py-2">
                        {draft.aiError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <label className="block sm:col-span-2">
                        <span className="block text-xs font-medium text-[#5C5C58] mb-1">Item Name</span>
                        <input
                          type="text"
                          value={draft.name}
                          onChange={(e) => updateDraft(draft.tempId, { name: e.target.value })}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                          placeholder="e.g., Ivory Ribbed Sweater"
                        />
                      </label>

                      <label className="block">
                        <span className="block text-xs font-medium text-[#5C5C58] mb-1">Category</span>
                        <select
                          value={draft.category}
                          onChange={(e) =>
                            updateDraft(draft.tempId, { category: e.target.value as ClothingCategory })
                          }
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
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
                          onChange={(e) => updateDraft(draft.tempId, { color: e.target.value })}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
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
                          onChange={(e) => updateDraft(draft.tempId, { pattern: e.target.value })}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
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
                          onChange={(e) => updateDraft(draft.tempId, { material: e.target.value })}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                          placeholder="e.g., Cotton, Wool, Unknown"
                        />
                      </label>

                      <label className="block">
                        <span className="block text-xs font-medium text-[#5C5C58] mb-1">Style</span>
                        <select
                          value={draft.style}
                          onChange={(e) => updateDraft(draft.tempId, { style: e.target.value })}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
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
                          onChange={(e) =>
                            updateDraft(draft.tempId, { formality: e.target.value as Formality })
                          }
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                        >
                          {FORMALITIES.map((f) => (
                            <option key={f} value={f}>{f}</option>
                          ))}
                        </select>
                      </label>

                      <label className="block">
                        <span className="block text-xs font-medium text-[#5C5C58] mb-1">
                          Brand <span className="text-[#757570] font-normal">(optional)</span>
                        </span>
                        <input
                          type="text"
                          value={draft.brand}
                          onChange={(e) => updateDraft(draft.tempId, { brand: e.target.value })}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                          placeholder="e.g., Uniqlo, Zara, Vintage"
                        />
                      </label>

                      <label className="block">
                        <span className="block text-xs font-medium text-[#5C5C58] mb-1">
                          Size <span className="text-[#757570] font-normal">(optional)</span>
                        </span>
                        <input
                          type="text"
                          value={draft.size}
                          onChange={(e) => updateDraft(draft.tempId, { size: e.target.value })}
                          className="w-full px-3 py-2 text-sm bg-white border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                          placeholder="e.g., M, 8, 32x30"
                        />
                      </label>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[#5C5C58] mb-1.5">Suitable Seasons</span>
                      <div className="flex flex-wrap gap-1.5">
                        {SEASONS.map((s) => {
                          const active = draft.seasons.includes(s);
                          return (
                            <button
                              key={s}
                              type="button"
                              onClick={() => toggleDraftSeason(draft.tempId, s)}
                              className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                                active
                                  ? 'bg-[#141413] text-white border-[#141413]'
                                  : 'bg-white text-[#5C5C58] border-[#E5E5E2] hover:border-[#141413]'
                              }`}
                            >
                              {s}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-[#5C5C58] mb-1.5">Occasions</span>
                      <div className="flex flex-wrap gap-1.5">
                        {OCCASIONS.map((o) => {
                          const active = draft.occasions.includes(o);
                          return (
                            <button
                              key={o}
                              type="button"
                              onClick={() => toggleDraftOccasion(draft.tempId, o)}
                              className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                                active
                                  ? 'bg-[#141413] text-white border-[#141413]'
                                  : 'bg-white text-[#5C5C58] border-[#E5E5E2] hover:border-[#141413]'
                              }`}
                            >
                              {o}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 px-6 py-4 border-t border-[#E5E5E2] bg-[#F8F8F7] shrink-0">
          <span className="text-xs text-[#757570] tabular-nums">
            {drafts.length === 0 ? 'No photos queued yet' : `${drafts.length} piece${drafts.length === 1 ? '' : 's'} ready to save`}
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleClose}
              className="px-4 py-2 text-sm font-medium text-[#141413] border border-[#E5E5E2] bg-white rounded-lg hover:bg-[#F0F0EE] transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={drafts.length === 0}
              onClick={handleSaveAll}
              className="px-5 py-2 text-sm font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              Save to Closet
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
