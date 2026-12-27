import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  KeyRound,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Trash2,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import {
  CATEGORIES,
  COLORS,
  FORMALITIES,
  OCCASIONS,
  PATTERNS,
  SEASONS,
  STYLES,
  generateId,
  type BulkImportDraft,
  type BulkImportSession,
  type ClothingCategory,
  type ClothingItem,
  type Formality,
  type Occasion,
  type Season,
} from '../types/wardrobe';
import { formatBytes, prepareBulkImagePair } from '../lib/imageUtils';
import { analyzeClothingLocally } from '../lib/localAnalyzer';
import {
  WorkerApiError,
  workerIdentifyClothing,
  type AIConnectionConfig,
} from '../lib/aiWorkerClient';
import { clearBulkImportSession, saveBulkImportSession } from '../lib/storage';

interface BulkImportModalProps {
  open: boolean;
  existingItems: ClothingItem[];
  initialSession: BulkImportSession | null;
  aiConfig: AIConnectionConfig | null;
  onOpenAIConnection: () => void;
  onSessionChange: (session: BulkImportSession | null) => void;
  onSaveItems: (items: ClothingItem[]) => void;
  onClose: () => void;
}

function sleepAbortable(ms: number, shouldStop: () => boolean): Promise<boolean> {
  return new Promise((resolve) => {
    const step = 200;
    let elapsed = 0;
    const tick = () => {
      if (shouldStop()) {
        resolve(false);
        return;
      }
      if (elapsed >= ms) {
        resolve(true);
        return;
      }
      elapsed += step;
      window.setTimeout(tick, step);
    };
    tick();
  });
}

function recomputeDuplicates(
  drafts: BulkImportDraft[],
  existingItems: ClothingItem[]
): BulkImportDraft[] {
  const existingHashes = new Set(
    existingItems.map((i) => i.imageHash).filter((h): h is string => Boolean(h))
  );
  const existingUrls = new Set(existingItems.map((i) => i.imageUrl).filter(Boolean));
  const seenBatchHashes = new Map<string, string>();

  return drafts.map((d) => {
    if (existingHashes.has(d.imageHash) || existingUrls.has(d.displayImageUrl)) {
      return {
        ...d,
        isDuplicate: true,
        duplicateReason: 'Already in your closet',
      };
    }
    const prevName = seenBatchHashes.get(d.imageHash);
    if (prevName) {
      return {
        ...d,
        isDuplicate: true,
        duplicateReason: `Duplicate of "${prevName}" in this batch`,
      };
    }
    seenBatchHashes.set(d.imageHash, d.name || d.fileName);
    return {
      ...d,
      isDuplicate: false,
      duplicateReason: undefined,
    };
  });
}

export function BulkImportModal({
  open,
  existingItems,
  initialSession,
  aiConfig,
  onOpenAIConnection,
  onSessionChange,
  onSaveItems,
  onClose,
}: BulkImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [drafts, setDrafts] = useState<BulkImportDraft[]>(() => initialSession?.drafts ?? []);
  const [sessionId, setSessionId] = useState<string>(() => initialSession?.id ?? generateId('bulk'));
  const [isDragging, setIsDragging] = useState(false);
  const [preparing, setPreparing] = useState<{ done: number; total: number } | null>(null);
  const [queueState, setQueueState] = useState<'idle' | 'running' | 'paused' | 'canceled'>('idle');
  const [paceMode, setPaceMode] = useState<'gentle' | 'slow' | 'fast'>('gentle');
  const [paceWait, setPaceWait] = useState<number | null>(null);
  const [rateLimitWait, setRateLimitWait] = useState<number | null>(null);
  const [dailyLimitHit, setDailyLimitHit] = useState(false);
  const [notice, setNotice] = useState<{ type: 'info' | 'ok' | 'error'; text: string } | null>(null);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [confirmClear, setConfirmClear] = useState(false);

  const draftsRef = useRef<BulkImportDraft[]>(drafts);
  const pauseRef = useRef(false);
  const cancelRef = useRef(false);
  const runningRef = useRef(false);
  const paceMsRef = useRef(6000);
  const hydratedSessionIdRef = useRef<string | null>(initialSession?.id ?? null);

  useEffect(() => {
    paceMsRef.current = paceMode === 'slow' ? 12000 : paceMode === 'fast' ? 1500 : 6000;
  }, [paceMode]);

  useEffect(() => {
    draftsRef.current = drafts;
  }, [drafts]);

  // Hydrate when opening with a saved resume session
  useEffect(() => {
    if (!open) return;
    if (initialSession && initialSession.id !== hydratedSessionIdRef.current) {
      hydratedSessionIdRef.current = initialSession.id;
      setSessionId(initialSession.id);
      const checked = recomputeDuplicates(initialSession.drafts, existingItems);
      setDrafts(checked);
      draftsRef.current = checked;
      setNotice({
        type: 'info',
        text: 'Resumed your unfinished import session. Completed photos will not be analyzed again.',
      });
    }
  }, [open, initialSession, existingItems]);

  // Re-evaluate duplicate status if closet changes while modal is open
  useEffect(() => {
    if (draftsRef.current.length === 0) return;
    setDrafts((prev) => recomputeDuplicates(prev, existingItems));
  }, [existingItems]);

  // Persist pending progress locally to IndexedDB (never includes access token!)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (drafts.length === 0) {
        return;
      }
      const session: BulkImportSession = {
        id: sessionId,
        updatedAt: new Date().toISOString(),
        drafts: drafts.map((d) => (d.status === 'processing' ? { ...d, status: 'pending' } : d)),
      };
      void saveBulkImportSession(session);
      onSessionChange(session);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [drafts, sessionId, onSessionChange]);

  const counts = useMemo(() => {
    const total = drafts.length;
    const completed = drafts.filter((d) => d.status === 'done').length;
    const processing = drafts.filter((d) => d.status === 'processing').length;
    const failed = drafts.filter((d) => d.status === 'failed').length;
    const remaining = drafts.filter((d) => d.status === 'pending').length;
    const selected = drafts.filter((d) => d.selected).length;
    const selectedValid = drafts.filter((d) => d.selected && d.name.trim().length > 0).length;
    const duplicates = drafts.filter((d) => d.isDuplicate).length;
    return { total, completed, processing, failed, remaining, selected, selectedValid, duplicates };
  }, [drafts]);

  const progressPct = counts.total > 0 ? Math.round(((counts.completed + counts.failed) / counts.total) * 100) : 0;

  const updateDraft = useCallback((id: string, patch: Partial<BulkImportDraft>) => {
    setDrafts((prev) => {
      const next = prev.map((d) => (d.id === id ? { ...d, ...patch } : d));
      draftsRef.current = next;
      return next;
    });
  }, []);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setNotice(null);

    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      setNotice({ type: 'error', text: 'Please select valid image files (JPG, PNG, HEIC, or WebP).' });
      return;
    }

    setPreparing({ done: 0, total: files.length });
    const newDrafts: BulkImportDraft[] = [];
    let failedReads = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const prepared = await prepareBulkImagePair(file);
        const localGuess = await analyzeClothingLocally(file.name, prepared.displayImageUrl);
        newDrafts.push({
          id: generateId('bitem'),
          fileName: file.name,
          displayImageUrl: prepared.displayImageUrl,
          aiImageUrl: prepared.aiImageUrl,
          aiSizeBytes: prepared.aiSizeBytes,
          imageHash: prepared.imageHash,
          status: 'pending',
          selected: true,
          isDuplicate: false,
          name: localGuess.name,
          category: localGuess.category,
          color: localGuess.color,
          secondaryColors: [],
          pattern: localGuess.pattern,
          material: localGuess.material,
          style: localGuess.style,
          seasons: localGuess.seasons,
          occasions: localGuess.occasions,
          formality: localGuess.formality,
          brand: '',
          size: '',
          notes: '',
        });
      } catch {
        failedReads++;
      }
      setPreparing({ done: i + 1, total: files.length });
    }

    setPreparing(null);
    if (newDrafts.length === 0) {
      setNotice({ type: 'error', text: 'None of the selected files could be processed as images.' });
      return;
    }

    const combined = recomputeDuplicates([...draftsRef.current, ...newDrafts], existingItems);
    const addedIdSet = new Set(newDrafts.map((nd) => nd.id));
    // Auto-deselect newly detected duplicates so users never accidentally double-import
    const adjusted = combined.map((d) =>
      addedIdSet.has(d.id) && d.isDuplicate ? { ...d, selected: false } : d
    );
    const addedDupes = adjusted.filter((d) => addedIdSet.has(d.id) && d.isDuplicate).length;
    draftsRef.current = adjusted;
    setDrafts(adjusted);

    setNotice({
      type: failedReads > 0 ? 'error' : 'ok',
      text: `Added ${newDrafts.length} optimized photo${newDrafts.length === 1 ? '' : 's'}${
        addedDupes > 0 ? ` (${addedDupes} possible duplicate${addedDupes === 1 ? '' : 's'} unchecked)` : ''
      }${failedReads > 0 ? ` · ${failedReads} unreadable file${failedReads === 1 ? '' : 's'} skipped` : ''}.`,
    });
  };

  const runQueue = useCallback(
    async (retryFailedOnly = false) => {
      if (runningRef.current) return;
      if (!aiConfig) {
        onOpenAIConnection();
        setNotice({
          type: 'info',
          text: 'Connect your Cloudflare Worker with your access token to start AI tagging. Your photos stay saved while you connect.',
        });
        return;
      }

      if (retryFailedOnly) {
        setDrafts((prev) => {
          const next = prev.map((d) =>
            d.status === 'failed' ? { ...d, status: 'pending' as const, error: undefined } : d
          );
          draftsRef.current = next;
          return next;
        });
      }

      pauseRef.current = false;
      cancelRef.current = false;
      runningRef.current = true;
      setQueueState('running');
      setNotice(null);
      setRateLimitWait(null);
      setPaceWait(null);
      setDailyLimitHit(false);
      let stoppedForDailyLimit = false;

      const waitWithCountdown = async (
        totalSeconds: number,
        onTick: (secLeft: number | null) => void
      ): Promise<boolean> => {
        for (let s = totalSeconds; s > 0; s--) {
          if (pauseRef.current || cancelRef.current) {
            onTick(null);
            return false;
          }
          onTick(s);
          const ok = await sleepAbortable(1000, () => pauseRef.current || cancelRef.current);
          if (!ok) {
            onTick(null);
            return false;
          }
        }
        onTick(null);
        return true;
      };

      try {
        while (true) {
          if (pauseRef.current || cancelRef.current) break;

          const nextDraft = draftsRef.current.find((d) => d.status === 'pending');
          if (!nextDraft) break;

          updateDraft(nextDraft.id, { status: 'processing', error: undefined });

          // Allow up to 4 total tries (initial + up to 3 automatic per-minute token-reset waits)
          let attempts = 0;
          let handled = false;

          while (!handled && attempts < 4) {
            attempts++;
            try {
              // Strictly sends ONLY the single photograph being analyzed
              const result = await workerIdentifyClothing(aiConfig, nextDraft.aiImageUrl);
              updateDraft(nextDraft.id, {
                status: 'done',
                error: undefined,
                name: result.name,
                category: result.category,
                color: result.color,
                secondaryColors: result.secondaryColors || [],
                pattern: result.pattern,
                material: result.material,
                style: result.style,
                seasons: result.seasons,
                occasions: result.occasions,
                formality: result.formality,
                brand: result.brand,
                notes: result.notes,
              });
              handled = true;
            } catch (err) {
              const apiErr = err instanceof WorkerApiError ? err : null;

              // Stop queue immediately on auth / CORS errors so we don't spam failing requests
              if (apiErr && (apiErr.status === 401 || apiErr.status === 403)) {
                updateDraft(nextDraft.id, { status: 'pending', error: apiErr.message });
                pauseRef.current = true;
                setQueueState('paused');
                setNotice({ type: 'error', text: apiErr.message });
                handled = true;
                break;
              }

              // DAILY limit reached: NEVER wait until tomorrow — pause immediately and keep progress safe
              if (
                apiErr &&
                apiErr.status === 429 &&
                (apiErr.rateLimitKind === 'daily' ||
                  (apiErr.retryAfterSeconds !== undefined && apiErr.retryAfterSeconds > 600))
              ) {
                stoppedForDailyLimit = true;
                setDailyLimitHit(true);
                pauseRef.current = true;
                updateDraft(nextDraft.id, {
                  status: 'pending',
                  error: 'Daily limit reached — left queued for tomorrow.',
                });
                setNotice({
                  type: 'error',
                  text: 'Daily AI limit reached, so the queue stopped automatically instead of waiting until tomorrow. Completed items are ready to review and save, and your remaining photos stay saved to resume tomorrow.',
                });
                handled = true;
                break;
              }

              // PER-MINUTE token/request limit reached: wait until reset (or next minute) & auto-resume
              if (apiErr && apiErr.status === 429 && attempts < 4) {
                const secondsToNextMinute = 60 - new Date().getSeconds() + 3;
                const suggested =
                  apiErr.retryAfterSeconds !== undefined && apiErr.retryAfterSeconds > 0
                    ? Math.ceil(apiErr.retryAfterSeconds) + 2
                    : secondsToNextMinute;
                const waitSec = Math.max(5, Math.min(suggested, 120));

                const finishedWait = await waitWithCountdown(waitSec, setRateLimitWait);
                if (!finishedWait) {
                  updateDraft(nextDraft.id, {
                    status: 'pending',
                    error: 'Paused while waiting for the per-minute limit to reset.',
                  });
                  handled = true;
                  break;
                }
                continue;
              }

              updateDraft(nextDraft.id, {
                status: 'failed',
                error:
                  err instanceof Error
                    ? err.message
                    : 'AI analysis failed for this photo. You can retry or edit it manually.',
              });
              handled = true;
            }
          }

          if (pauseRef.current || cancelRef.current) break;

          // Only pace if there is another pending photo waiting
          const hasMore = draftsRef.current.some((d) => d.status === 'pending');
          if (hasMore) {
            const delayMs = paceMsRef.current;
            if (delayMs >= 2000) {
              const sec = Math.ceil(delayMs / 1000);
              const ok = await waitWithCountdown(sec, setPaceWait);
              if (!ok) break;
            } else {
              const ok = await sleepAbortable(delayMs, () => pauseRef.current || cancelRef.current);
              if (!ok) break;
            }
          }
        }
      } finally {
        runningRef.current = false;
        setRateLimitWait(null);
        setPaceWait(null);
        if (cancelRef.current) {
          setQueueState('canceled');
          setNotice({
            type: 'info',
            text: 'Import stopped. Completed items are preserved — you can review, save, or resume anytime.',
          });
        } else if (stoppedForDailyLimit) {
          setQueueState('paused');
        } else if (pauseRef.current) {
          setQueueState('paused');
          setNotice((prev) =>
            prev?.type === 'error'
              ? prev
              : {
                  type: 'info',
                  text: 'Queue paused. Progress is saved locally so you can resume right where you left off.',
                }
          );
        } else {
          setQueueState('idle');
          const failCount = draftsRef.current.filter((d) => d.status === 'failed').length;
          const doneCount = draftsRef.current.filter((d) => d.status === 'done').length;
          setNotice({
            type: failCount > 0 ? 'info' : 'ok',
            text:
              failCount > 0
                ? `Finished analyzing: ${doneCount} ready, ${failCount} failed. Review your cards below or click Retry Failed.`
                : `All ${doneCount} photo${doneCount === 1 ? '' : 's'} analyzed! Review details and click Save Approved to Closet.`,
          });
        }
      }
    },
    [aiConfig, onOpenAIConnection, updateDraft]
  );

  const handlePause = () => {
    pauseRef.current = true;
  };

  const handleCancelQueue = () => {
    cancelRef.current = true;
    pauseRef.current = true;
  };

  const handleRemoveDraft = (id: string) => {
    setDrafts((prev) => {
      const filtered = prev.filter((d) => d.id !== id);
      const next = recomputeDuplicates(filtered, existingItems);
      draftsRef.current = next;
      if (next.length === 0) {
        void clearBulkImportSession();
        onSessionChange(null);
      }
      return next;
    });
  };

  const handleApproveAllValid = () => {
    setDrafts((prev) => {
      const next = prev.map((d) => ({
        ...d,
        selected: !d.isDuplicate && d.name.trim().length > 0,
      }));
      draftsRef.current = next;
      return next;
    });
  };

  const handleDeselectAll = () => {
    setDrafts((prev) => {
      const next = prev.map((d) => ({ ...d, selected: false }));
      draftsRef.current = next;
      return next;
    });
  };

  const handleSaveApproved = async () => {
    const approved = drafts.filter((d) => d.selected && d.name.trim().length > 0);
    if (approved.length === 0) {
      setNotice({ type: 'error', text: 'Select at least one valid item to save to your closet.' });
      return;
    }

    const newItems: ClothingItem[] = approved.map((d) => ({
      id: generateId('item'),
      name: d.name.trim() || 'Untitled Piece',
      category: d.category,
      color: d.color,
      secondaryColors: d.secondaryColors.length > 0 ? d.secondaryColors : undefined,
      pattern: d.pattern || 'Solid',
      material: d.material.trim() || 'Unknown',
      style: d.style,
      seasons: d.seasons.length > 0 ? d.seasons : ['Spring', 'Fall'],
      occasions: d.occasions.length > 0 ? d.occasions : ['Casual'],
      formality: d.formality,
      brand: d.brand.trim(),
      size: d.size.trim() || undefined,
      notes: d.notes.trim() || undefined,
      imageUrl: d.displayImageUrl,
      imageHash: d.imageHash,
      favorite: false,
      isSample: false,
      createdAt: new Date().toISOString(),
    }));

    onSaveItems(newItems);

    const remaining = drafts.filter((d) => !approved.some((a) => a.id === d.id));
    if (remaining.length === 0) {
      setDrafts([]);
      draftsRef.current = [];
      const nextId = generateId('bulk');
      setSessionId(nextId);
      hydratedSessionIdRef.current = null;
      await clearBulkImportSession();
      onSessionChange(null);
      setNotice(null);
      onClose();
    } else {
      const refreshed = recomputeDuplicates(remaining, [...newItems, ...existingItems]);
      setDrafts(refreshed);
      draftsRef.current = refreshed;
      setNotice({
        type: 'ok',
        text: `Saved ${newItems.length} item${newItems.length === 1 ? '' : 's'} to your closet. ${refreshed.length} item${refreshed.length === 1 ? '' : 's'} left in this review session.`,
      });
    }
  };

  const handleClearSession = async () => {
    cancelRef.current = true;
    pauseRef.current = true;
    setDrafts([]);
    draftsRef.current = [];
    setConfirmClear(false);
    setNotice(null);
    setQueueState('idle');
    setSessionId(generateId('bulk'));
    hydratedSessionIdRef.current = null;
    await clearBulkImportSession();
    onSessionChange(null);
  };

  const handleCloseKeepProgress = () => {
    if (runningRef.current) {
      pauseRef.current = true;
    }
    onClose();
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    void handleFilesSelected(e.dataTransfer.files);
  };

  const toggleSeason = (draft: BulkImportDraft, season: Season) => {
    const exists = draft.seasons.includes(season);
    const next = exists ? draft.seasons.filter((s) => s !== season) : [...draft.seasons, season];
    updateDraft(draft.id, { seasons: next });
  };

  const toggleOccasion = (draft: BulkImportDraft, occasion: Occasion) => {
    const exists = draft.occasions.includes(occasion);
    const next = exists ? draft.occasions.filter((o) => o !== occasion) : [...draft.occasions, occasion];
    updateDraft(draft.id, { occasions: next });
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#141413]/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-title"
      onClick={handleCloseKeepProgress}
    >
      <div
        className="w-full sm:max-w-5xl max-h-[94vh] bg-[#F8F8F7] rounded-t-2xl sm:rounded-xl border border-[#E5E5E2] flex flex-col overflow-hidden animate-panel-in shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 py-4 bg-white border-b border-[#E5E5E2] shrink-0">
          <div>
            <h2 id="bulk-import-title" className="font-editorial text-2xl sm:text-3xl font-medium text-[#141413] leading-tight">
              Bulk Import with AI
            </h2>
            <p className="text-xs text-[#757570] mt-0.5">
              One photo per item · Analyzed one at a time via your private Qwen Worker · Progress saves automatically.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenAIConnection}
              className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                aiConfig
                  ? 'border-[#CFE0D5] bg-[#F1F6F3] text-[#2F5740]'
                  : 'border-[#E5E5E2] bg-white text-[#141413] hover:bg-[#F0F0EE]'
              }`}
            >
              <KeyRound className="w-3.5 h-3.5" />
              {aiConfig ? 'AI Connected' : 'Connect AI'}
            </button>
            <button
              type="button"
              onClick={handleCloseKeepProgress}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#757570] hover:text-[#141413] rounded-lg hover:bg-[#F0F0EE] transition-colors"
              aria-label="Close bulk import (progress stays saved)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Upload & Camera Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={onDrop}
            className={`border border-dashed rounded-xl px-5 py-6 text-center transition-colors bg-white ${
              isDragging ? 'border-[#141413] bg-[#F0F0EE]' : 'border-[#CFCFC9] hover:border-[#141413]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                void handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <Upload className="w-6 h-6 text-[#5C5C58] stroke-[1.5] mx-auto mb-2" />
            <p className="text-sm font-medium text-[#141413]">
              Drop clothing photos here or choose from your device
            </p>
            <p className="text-xs text-[#757570] mt-1">
              Large photos are automatically resized locally before AI tagging while keeping a crisp display copy.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] transition-colors"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                Select Photos
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#141413] bg-white border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
                Take Photo
              </button>
              {!aiConfig && (
                <button
                  type="button"
                  onClick={onOpenAIConnection}
                  className="sm:hidden inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#6B2737] bg-[#FDF2F4] border border-[#EBCAD1] rounded-lg"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Connect AI
                </button>
              )}
            </div>
            {preparing && (
              <p className="inline-flex items-center gap-2 text-xs text-[#5C5C58] mt-3 tabular-nums">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Optimizing photos locally ({preparing.done} of {preparing.total})...
              </p>
            )}
          </div>

          {/* Feedback Notice */}
          {notice && (
            <div
              className={`flex items-start gap-2.5 px-4 py-3 rounded-xl text-xs border ${
                notice.type === 'ok'
                  ? 'bg-[#F1F6F3] border-[#CFE0D5] text-[#2F5740]'
                  : notice.type === 'error'
                    ? 'bg-[#FDF2F4] border-[#EBCAD1] text-[#6B2737]'
                    : 'bg-white border-[#E5E5E2] text-[#4A4A46]'
              }`}
            >
              {notice.type === 'ok' ? (
                <Check className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span className="leading-relaxed">{notice.text}</span>
            </div>
          )}

          {/* Smart Queue Status & Controls */}
          {drafts.length > 0 && (
            <section className="bg-white border border-[#E5E5E2] rounded-xl p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 text-center">
                <div className="bg-[#F8F8F7] rounded-lg py-2 px-2">
                  <div className="text-lg font-semibold text-[#141413] tabular-nums">{counts.total}</div>
                  <div className="text-[10px] text-[#757570]">Total</div>
                </div>
                <div className="bg-[#F1F6F3] rounded-lg py-2 px-2">
                  <div className="text-lg font-semibold text-[#2F5740] tabular-nums">{counts.completed}</div>
                  <div className="text-[10px] text-[#2F5740]">Completed</div>
                </div>
                <div className="bg-[#F8F8F7] rounded-lg py-2 px-2">
                  <div className="text-lg font-semibold text-[#141413] tabular-nums">{counts.processing}</div>
                  <div className="text-[10px] text-[#757570]">Processing</div>
                </div>
                <div className="bg-[#FDF2F4] rounded-lg py-2 px-2">
                  <div className="text-lg font-semibold text-[#6B2737] tabular-nums">{counts.failed}</div>
                  <div className="text-[10px] text-[#6B2737]">Failed</div>
                </div>
                <div className="bg-[#F8F8F7] rounded-lg py-2 px-2 col-span-2 sm:col-span-1">
                  <div className="text-lg font-semibold text-[#141413] tabular-nums">{counts.remaining}</div>
                  <div className="text-[10px] text-[#757570]">Remaining</div>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="space-y-1.5">
                <div className="h-2 w-full bg-[#EFEFEC] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#141413] transition-all duration-300 ease-out"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#757570] tabular-nums">
                  <span>{progressPct}% processed sequentially (never sends your whole closet)</span>
                  {rateLimitWait !== null ? (
                    <span className="text-[#6B2737] font-medium">
                      Per-minute token limit reached — auto-resuming in {rateLimitWait}s
                    </span>
                  ) : paceWait !== null ? (
                    <span className="text-[#4A4A46] font-medium">
                      Slow pacing active — next photo in {paceWait}s
                    </span>
                  ) : dailyLimitHit ? (
                    <span className="text-[#6B2737] font-medium">
                      Daily limit reached — paused until tomorrow
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Request Pacing Selector (prevents hitting per-minute token limits) */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs border-t border-[#EFEFEC]">
                <span className="text-[#5C5C58] font-medium">Request speed</span>
                <div className="inline-flex rounded-lg border border-[#E5E5E2] overflow-hidden bg-[#F8F8F7]">
                  {(
                    [
                      { id: 'slow', label: 'Slow (12s)' },
                      { id: 'gentle', label: 'Gentle (6s)' },
                      { id: 'fast', label: 'Fast (1.5s)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPaceMode(opt.id)}
                      className={`px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                        paceMode === opt.id
                          ? 'bg-[#141413] text-white'
                          : 'text-[#5C5C58] hover:text-[#141413]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Queue Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {queueState === 'running' ? (
                  <>
                    <button
                      type="button"
                      onClick={handlePause}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#141413] bg-white border border-[#141413] rounded-lg hover:bg-[#F0F0EE] transition-colors"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      Pause
                    </button>
                    <button
                      type="button"
                      onClick={handleCancelQueue}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#6B2737] bg-white border border-[#EBCAD1] rounded-lg hover:bg-[#FDF2F4] transition-colors"
                    >
                      <Square className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    {counts.remaining > 0 && (
                      <button
                        type="button"
                        onClick={() => void runQueue(false)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] transition-colors"
                      >
                        {queueState === 'paused' || queueState === 'canceled' || counts.completed > 0 ? (
                          <Play className="w-3.5 h-3.5" />
                        ) : (
                          <Wand2 className="w-3.5 h-3.5" />
                        )}
                        {counts.completed > 0 || queueState === 'paused' || queueState === 'canceled'
                          ? `Resume AI Tagging (${counts.remaining})`
                          : `Start AI Tagging (${counts.remaining})`}
                      </button>
                    )}
                    {counts.failed > 0 && (
                      <button
                        type="button"
                        onClick={() => void runQueue(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#6B2737] bg-[#FDF2F4] border border-[#EBCAD1] rounded-lg hover:bg-[#FBE4E9] transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Retry Failed ({counts.failed})
                      </button>
                    )}
                  </>
                )}

                <span className="hidden sm:inline-block h-4 w-px bg-[#E5E5E2] mx-1" aria-hidden="true" />

                <button
                  type="button"
                  onClick={handleApproveAllValid}
                  className="px-3 py-2 text-xs font-medium text-[#141413] border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] transition-colors"
                >
                  Approve All Valid
                </button>
                <button
                  type="button"
                  onClick={handleDeselectAll}
                  className="px-3 py-2 text-xs text-[#5C5C58] hover:text-[#141413] transition-colors"
                >
                  Deselect All
                </button>

                {!confirmClear ? (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="ml-auto px-3 py-2 text-xs text-[#757570] hover:text-[#6B2737] transition-colors"
                  >
                    Clear Session
                  </button>
                ) : (
                  <div className="ml-auto flex items-center gap-2 text-xs">
                    <span className="text-[#6B2737]">Discard all drafts?</span>
                    <button
                      type="button"
                      onClick={() => void handleClearSession()}
                      className="font-semibold text-[#6B2737] underline underline-offset-2"
                    >
                      Yes, clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="text-[#5C5C58]"
                    >
                      Keep
                    </button>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Editable Bulk Review Grid */}
          {drafts.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {drafts.map((draft) => {
                const isExpanded = Boolean(expandedIds[draft.id]);
                const statusLabel =
                  draft.status === 'done'
                    ? 'AI Tagged'
                    : draft.status === 'processing'
                      ? 'Analyzing...'
                      : draft.status === 'failed'
                        ? 'Failed'
                        : 'Queued';
                const statusColor =
                  draft.status === 'done'
                    ? 'text-[#2F5740]'
                    : draft.status === 'failed'
                      ? 'text-[#6B2737]'
                      : 'text-[#757570]';

                return (
                  <article
                    key={draft.id}
                    className={`bg-white border rounded-xl p-4 space-y-3 transition-colors ${
                      draft.isDuplicate
                        ? 'border-[#E6B8B8]'
                        : draft.selected
                          ? 'border-[#141413]'
                          : 'border-[#E5E5E2] opacity-85'
                    }`}
                  >
                    <div className="flex gap-3.5 items-start">
                      {/* Photo thumbnail + selection */}
                      <div className="w-24 sm:w-28 shrink-0 space-y-2">
                        <div className="relative aspect-[3/4] rounded-lg overflow-hidden bg-[#F0F0EE]">
                          <img
                            src={draft.displayImageUrl}
                            alt={draft.name}
                            className="w-full h-full object-cover"
                          />
                          {draft.status === 'processing' && (
                            <div className="absolute inset-0 bg-[#141413]/50 flex items-center justify-center text-white">
                              <Loader2 className="w-5 h-5 animate-spin" />
                            </div>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-1 text-[10px] text-[#757570] tabular-nums">
                          <span>AI: {formatBytes(draft.aiSizeBytes)}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveDraft(draft.id)}
                            className="text-[#757570] hover:text-[#6B2737] p-0.5"
                            aria-label={`Remove ${draft.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Core editable summary */}
                      <div className="flex-1 min-w-0 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#141413] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={draft.selected}
                              onChange={(e) => updateDraft(draft.id, { selected: e.target.checked })}
                              className="w-4 h-4 accent-[#141413] rounded"
                            />
                            Include
                          </label>
                          <span className={`text-[11px] font-medium ${statusColor}`}>
                            {statusLabel}
                          </span>
                        </div>

                        {draft.isDuplicate && (
                          <p className="text-[11px] text-[#6B2737] bg-[#FDF2F4] border border-[#EBCAD1] rounded-md px-2.5 py-1.5">
                            Possible duplicate: {draft.duplicateReason}
                          </p>
                        )}

                        {draft.error && (
                          <p className="text-[11px] text-[#6B2737] bg-[#FDF2F4] border border-[#EBCAD1] rounded-md px-2.5 py-1.5">
                            {draft.error}
                          </p>
                        )}

                        <input
                          type="text"
                          value={draft.name}
                          onChange={(e) => updateDraft(draft.id, { name: e.target.value })}
                          placeholder="Item name"
                          className="w-full px-2.5 py-1.5 text-sm font-medium bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg focus:border-[#141413] focus:bg-white outline-none"
                        />

                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={draft.category}
                            onChange={(e) =>
                              updateDraft(draft.id, { category: e.target.value as ClothingCategory })
                            }
                            aria-label="Category"
                            className="w-full px-2 py-1.5 text-xs bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                          >
                            {CATEGORIES.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                          <select
                            value={draft.color}
                            onChange={(e) => updateDraft(draft.id, { color: e.target.value })}
                            aria-label="Primary color"
                            className="w-full px-2 py-1.5 text-xs bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                          >
                            {COLORS.map((c) => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#757570]">
                          <span className="truncate">
                            {draft.pattern} · {draft.material || 'Unknown'} · {draft.style}
                            {draft.brand ? ` · ${draft.brand}` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedIds((prev) => ({ ...prev, [draft.id]: !prev[draft.id] }))
                            }
                            className="inline-flex items-center gap-1 font-medium text-[#141413] shrink-0 hover:text-[#6B2737]"
                          >
                            {isExpanded ? 'Less' : 'Edit all'}
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Expanded full metadata editor */}
                    {isExpanded && (
                      <div className="pt-3 border-t border-[#EFEFEC] space-y-3 text-xs">
                        <div className="grid grid-cols-2 gap-2.5">
                          <label className="block">
                            <span className="block text-[11px] text-[#757570] mb-1">Pattern</span>
                            <select
                              value={draft.pattern}
                              onChange={(e) => updateDraft(draft.id, { pattern: e.target.value })}
                              className="w-full px-2.5 py-1.5 bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg outline-none focus:border-[#141413]"
                            >
                              {PATTERNS.map((p) => (
                                <option key={p} value={p}>{p}</option>
                              ))}
                            </select>
                          </label>
                          <label className="block">
                            <span className="block text-[11px] text-[#757570] mb-1">Material</span>
                            <input
                              type="text"
                              value={draft.material}
                              onChange={(e) => updateDraft(draft.id, { material: e.target.value })}
                              placeholder="Unknown"
                              className="w-full px-2.5 py-1.5 bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg outline-none focus:border-[#141413]"
                            />
                          </label>
                          <label className="block">
                            <span className="block text-[11px] text-[#757570] mb-1">Style</span>
                            <select
                              value={draft.style}
                              onChange={(e) => updateDraft(draft.id, { style: e.target.value })}
                              className="w-full px-2.5 py-1.5 bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg outline-none focus:border-[#141413]"
                            >
                              {STYLES.map((s) => (
                                <option key={s} value={s}>{s}</option>
                              ))}
                            </select>
                          </label>
                          <label className="block">
                            <span className="block text-[11px] text-[#757570] mb-1">Formality</span>
                            <select
                              value={draft.formality}
                              onChange={(e) =>
                                updateDraft(draft.id, { formality: e.target.value as Formality })
                              }
                              className="w-full px-2.5 py-1.5 bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg outline-none focus:border-[#141413]"
                            >
                              {FORMALITIES.map((f) => (
                                <option key={f} value={f}>{f}</option>
                              ))}
                            </select>
                          </label>
                          <label className="block">
                            <span className="block text-[11px] text-[#757570] mb-1">Brand (optional)</span>
                            <input
                              type="text"
                              value={draft.brand}
                              onChange={(e) => updateDraft(draft.id, { brand: e.target.value })}
                              placeholder="Leave blank if unknown"
                              className="w-full px-2.5 py-1.5 bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg outline-none focus:border-[#141413]"
                            />
                          </label>
                          <label className="block">
                            <span className="block text-[11px] text-[#757570] mb-1">Size (optional)</span>
                            <input
                              type="text"
                              value={draft.size}
                              onChange={(e) => updateDraft(draft.id, { size: e.target.value })}
                              placeholder="e.g., M, 8, 32x30"
                              className="w-full px-2.5 py-1.5 bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg outline-none focus:border-[#141413]"
                            />
                          </label>
                          <label className="block col-span-2">
                            <span className="block text-[11px] text-[#757570] mb-1">
                              Secondary colors (comma separated)
                            </span>
                            <input
                              type="text"
                              value={draft.secondaryColors.join(', ')}
                              onChange={(e) =>
                                updateDraft(draft.id, {
                                  secondaryColors: e.target.value
                                    .split(',')
                                    .map((s) => s.trim())
                                    .filter(Boolean)
                                    .slice(0, 4),
                                })
                              }
                              placeholder="e.g., Ivory, Gold"
                              className="w-full px-2.5 py-1.5 bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg outline-none focus:border-[#141413]"
                            />
                          </label>
                          <label className="block col-span-2">
                            <span className="block text-[11px] text-[#757570] mb-1">Description / Notes</span>
                            <textarea
                              rows={2}
                              value={draft.notes}
                              onChange={(e) => updateDraft(draft.id, { notes: e.target.value })}
                              placeholder="Fit, texture, or styling notes..."
                              className="w-full px-2.5 py-1.5 bg-[#F8F8F7] border border-[#E5E5E2] rounded-lg outline-none focus:border-[#141413] resize-none"
                            />
                          </label>
                        </div>

                        <div>
                          <span className="block text-[11px] text-[#757570] mb-1">Seasons</span>
                          <div className="flex flex-wrap gap-1.5">
                            {SEASONS.map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => toggleSeason(draft, s)}
                                className={`px-2.5 py-1 rounded-md border transition-colors ${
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
                          <span className="block text-[11px] text-[#757570] mb-1">Occasions</span>
                          <div className="flex flex-wrap gap-1.5">
                            {OCCASIONS.map((o) => (
                              <button
                                key={o}
                                type="button"
                                onClick={() => toggleOccasion(draft, o)}
                                className={`px-2.5 py-1 rounded-md border transition-colors ${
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
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3.5 bg-white border-t border-[#E5E5E2] shrink-0">
          <div className="text-xs text-[#757570] tabular-nums">
            {drafts.length === 0
              ? 'No photos queued'
              : `${counts.selectedValid} selected to save${
                  counts.duplicates > 0 ? ` · ${counts.duplicates} duplicate${counts.duplicates === 1 ? '' : 's'} flagged` : ''
                }`}
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleCloseKeepProgress}
              className="px-4 py-2 text-xs font-medium text-[#141413] bg-white border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] transition-colors"
            >
              {drafts.length > 0 ? 'Save Progress & Close' : 'Close'}
            </button>
            <button
              type="button"
              disabled={counts.selectedValid === 0 || queueState === 'running'}
              onClick={() => void handleSaveApproved()}
              className="px-5 py-2 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              Save Approved to Closet ({counts.selectedValid})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
