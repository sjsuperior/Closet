import { useEffect, useMemo, useState } from 'react';
import {
  Shirt,
  Layers,
  MessageSquare,
  Calendar,
  Heart,
  User,
  HardDrive,
  Plus,
  MoreHorizontal,
  X,
  Check,
  AlertCircle,
  KeyRound,
} from 'lucide-react';
import {
  getAllItemIdsFromOutfit,
  getSlotForCategory,
  itemIdsToSlots,
  type ActiveView,
  type BulkImportSession,
  type CalendarEntry,
  type ClothingItem,
  type Outfit,
  type OutfitCollection,
  type OutfitSlots,
  type StyleProfile,
  type StylistMessage,
  type WardrobeState,
} from './types/wardrobe';
import {
  loadBulkImportSession,
  loadWardrobeState,
  mergeWardrobeStates,
  saveWardrobeState,
} from './lib/storage';
import { createEmptyWardrobeState, createInitialWardrobeState } from './lib/sampleData';
import { ClosetView } from './views/ClosetView';
import { OutfitBuilderView } from './views/OutfitBuilderView';
import { StylistView } from './views/StylistView';
import { CalendarView } from './views/CalendarView';
import { CollectionsView } from './views/CollectionsView';
import { StyleProfileView } from './views/StyleProfileView';
import { StorageBackupView } from './views/StorageBackupView';
import { UploadModal } from './components/UploadModal';
import { BulkImportModal } from './components/BulkImportModal';
import { ItemDetailModal } from './components/ItemDetailModal';
import { ConfirmModal } from './components/ConfirmModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AIConnectionModal } from './components/AIConnectionPanel';
import {
  loadSavedWorkerUrl,
  saveWorkerUrl,
  type AIConnectionConfig,
} from './lib/aiWorkerClient';

const NAV_ITEMS: Array<{ id: ActiveView; label: string; icon: typeof Shirt }> = [
  { id: 'closet', label: 'Closet', icon: Shirt },
  { id: 'builder', label: 'Outfit Builder', icon: Layers },
  { id: 'stylist', label: 'Smart Stylist', icon: MessageSquare },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'collections', label: 'Collections', icon: Heart },
  { id: 'profile', label: 'Style Profile', icon: User },
  { id: 'storage', label: 'Storage & Backup', icon: HardDrive },
];

const VIEW_TITLES: Record<ActiveView, { title: string; subtitle: string }> = {
  closet: { title: 'My Closet', subtitle: 'Your personal digital wardrobe, saved privately in this browser.' },
  builder: { title: 'Outfit Builder', subtitle: 'Arrange and swap pieces from your closet into complete looks.' },
  stylist: { title: 'Smart Stylist', subtitle: 'Free offline outfit ideas built strictly from the clothes you own.' },
  calendar: { title: 'Outfit Calendar', subtitle: 'Plan upcoming looks and keep track of what you wear.' },
  collections: { title: 'Favorites & Collections', subtitle: 'Curate go-to outfits by mood, trip, or season.' },
  profile: { title: 'Style Profile', subtitle: 'Share your favorite colors, fits, and things to avoid.' },
  storage: { title: 'Storage & Backup', subtitle: 'Manage free browser storage and download backups anytime.' },
};

export default function App() {
  const [state, setState] = useState<WardrobeState>(() => createInitialWardrobeState());
  const [hydrated, setHydrated] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);

  // Worker URL is non-secret; accessToken is strictly held in React memory ONLY (never persisted).
  const [workerUrl, setWorkerUrl] = useState<string>(() => loadSavedWorkerUrl());
  const [accessToken, setAccessToken] = useState<string>('');
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const aiConfig: AIConnectionConfig | null = useMemo(
    () => (workerUrl && accessToken ? { workerUrl, accessToken } : null),
    [workerUrl, accessToken]
  );

  const [activeView, setActiveView] = useState<ActiveView>('closet');
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkSession, setBulkSession] = useState<BulkImportSession | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);

  // Outfit Builder draft state
  const [builderSlots, setBuilderSlots] = useState<OutfitSlots>({ accessories: [] });
  const [editingOutfitId, setEditingOutfitId] = useState<string | null>(null);
  const [builderResetKey, setBuilderResetKey] = useState(0);

  // Stylist handoff state
  const [stylistAttachedIds, setStylistAttachedIds] = useState<string[]>([]);
  const [stylistPendingPrompt, setStylistPendingPrompt] = useState<string | null>(null);

  // Calendar handoff state
  const [preselectedPlanOutfitId, setPreselectedPlanOutfitId] = useState<string | null>(null);

  // Confirmation dialogs & subtle toast
  const [confirmState, setConfirmState] = useState<{
    title: string;
    description: string;
    confirmLabel: string;
    destructive?: boolean;
    onConfirm: () => void;
  } | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  };

  // Load persisted IndexedDB wardrobe & any unfinished bulk import session on boot
  useEffect(() => {
    let active = true;
    Promise.all([loadWardrobeState(), loadBulkImportSession()])
      .then(([loaded, savedBulk]) => {
        if (!active) return;
        setState(loaded);
        if (savedBulk) setBulkSession(savedBulk);
        setHydrated(true);
      })
      .catch(() => {
        if (!active) return;
        setHydrated(true);
      });

    return () => {
      active = false;
    };
  }, []);

  // Persist every wardrobe change back to IndexedDB
  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    saveWardrobeState(state)
      .then(() => {
        if (active) setStorageError(null);
      })
      .catch((err) => {
        if (active) {
          setStorageError(err instanceof Error ? err.message : 'Unable to save changes to browser storage.');
        }
      });
    return () => {
      active = false;
    };
  }, [state, hydrated]);

  // Derived wear counts & outfit usage counts per item
  const wearCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const outfitsById = new Map(state.outfits.map((o) => [o.id, o]));
    for (const entry of state.calendarEntries) {
      if (!entry.worn) continue;
      const outfit = outfitsById.get(entry.outfitId);
      if (!outfit) continue;
      for (const itemId of getAllItemIdsFromOutfit(outfit)) {
        counts[itemId] = (counts[itemId] || 0) + 1;
      }
    }
    return counts;
  }, [state.calendarEntries, state.outfits]);

  const outfitCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const outfit of state.outfits) {
      for (const itemId of getAllItemIdsFromOutfit(outfit)) {
        counts[itemId] = (counts[itemId] || 0) + 1;
      }
    }
    return counts;
  }, [state.outfits]);

  const selectedItem = selectedItemId
    ? state.items.find((i) => i.id === selectedItemId) || null
    : null;

  const hasSampleItems = state.items.some((i) => i.isSample);

  // Handlers
  const handleAddItems = (newItems: ClothingItem[]) => {
    setState((prev) => {
      const existingIds = new Set(prev.items.map((i) => i.id));
      const uniqueAdded = newItems.filter((item) => !existingIds.has(item.id));
      return { ...prev, items: [...uniqueAdded, ...prev.items] };
    });
    showToast(`Added ${newItems.length} piece${newItems.length === 1 ? '' : 's'} to your closet.`);
  };

  const handleUpdateItem = (updated: ClothingItem) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === updated.id ? updated : item)),
    }));
  };

  const handleToggleItemFavorite = (itemId: string) => {
    setState((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === itemId ? { ...item, favorite: !item.favorite } : item
      ),
    }));
  };

  const handleDeleteItemRequest = (itemId: string) => {
    const target = state.items.find((i) => i.id === itemId);
    if (!target) return;
    setConfirmState({
      title: 'Delete clothing item?',
      description: `Remove "${target.name}" from your closet? It will also be removed from any saved outfits.`,
      confirmLabel: 'Delete item',
      destructive: true,
      onConfirm: () => {
        setState((prev) => ({
          ...prev,
          items: prev.items.filter((i) => i.id !== itemId),
          outfits: prev.outfits.map((o) => ({
            ...o,
            slots: {
              outerwear: o.slots.outerwear === itemId ? undefined : o.slots.outerwear,
              top: o.slots.top === itemId ? undefined : o.slots.top,
              bottom: o.slots.bottom === itemId ? undefined : o.slots.bottom,
              shoes: o.slots.shoes === itemId ? undefined : o.slots.shoes,
              accessories: o.slots.accessories.filter((id) => id !== itemId),
            },
          })),
        }));
        if (selectedItemId === itemId) setSelectedItemId(null);
        setConfirmState(null);
        showToast('Item deleted.');
      },
    });
  };

  const handleRemoveSamplesRequest = () => {
    setConfirmState({
      title: 'Remove sample items?',
      description:
        'This will clear the 6 starter sample pieces and sample outfits so your closet contains only your own uploads. Any items you uploaded will remain untouched.',
      confirmLabel: 'Remove samples',
      destructive: true,
      onConfirm: () => {
        setState((prev) => {
          const sampleIds = new Set(prev.items.filter((i) => i.isSample).map((i) => i.id));
          const remainingOutfits = prev.outfits.filter((o) => !o.isSample);
          const remainingOutfitIds = new Set(remainingOutfits.map((o) => o.id));
          return {
            ...prev,
            samplesDismissed: true,
            items: prev.items.filter((i) => !i.isSample),
            outfits: remainingOutfits.map((o) => ({
              ...o,
              slots: {
                outerwear: o.slots.outerwear && sampleIds.has(o.slots.outerwear) ? undefined : o.slots.outerwear,
                top: o.slots.top && sampleIds.has(o.slots.top) ? undefined : o.slots.top,
                bottom: o.slots.bottom && sampleIds.has(o.slots.bottom) ? undefined : o.slots.bottom,
                shoes: o.slots.shoes && sampleIds.has(o.slots.shoes) ? undefined : o.slots.shoes,
                accessories: o.slots.accessories.filter((id) => !sampleIds.has(id)),
              },
            })),
            calendarEntries: prev.calendarEntries.filter((e) => remainingOutfitIds.has(e.outfitId)),
          };
        });
        setBuilderSlots({ accessories: [] });
        setEditingOutfitId(null);
        setConfirmState(null);
        showToast('Sample starter items removed.');
      },
    });
  };

  const handleSaveOutfit = (outfit: Outfit) => {
    setState((prev) => {
      const exists = prev.outfits.some((o) => o.id === outfit.id);
      return {
        ...prev,
        outfits: exists
          ? prev.outfits.map((o) => (o.id === outfit.id ? outfit : o))
          : [outfit, ...prev.outfits],
      };
    });
    showToast('Outfit saved.');
  };

  const handleDeleteOutfitRequest = (outfitId: string) => {
    const target = state.outfits.find((o) => o.id === outfitId);
    if (!target) return;
    setConfirmState({
      title: 'Delete outfit?',
      description: `Delete "${target.name}"? Your individual clothing items will stay safe in your closet.`,
      confirmLabel: 'Delete outfit',
      destructive: true,
      onConfirm: () => {
        setState((prev) => ({
          ...prev,
          outfits: prev.outfits.filter((o) => o.id !== outfitId),
          calendarEntries: prev.calendarEntries.filter((e) => e.outfitId !== outfitId),
        }));
        if (editingOutfitId === outfitId) {
          setEditingOutfitId(null);
          setBuilderSlots({ accessories: [] });
        }
        setConfirmState(null);
        showToast('Outfit deleted.');
      },
    });
  };

  const handleToggleFavoriteOutfit = (outfitId: string) => {
    setState((prev) => ({
      ...prev,
      outfits: prev.outfits.map((o) => (o.id === outfitId ? { ...o, favorite: !o.favorite } : o)),
    }));
  };

  const handleAddItemToBuilder = (item: ClothingItem) => {
    const slot = getSlotForCategory(item.category);
    setBuilderSlots((prev) =>
      slot === 'accessories'
        ? { ...prev, accessories: Array.from(new Set([...prev.accessories, item.id])) }
        : { ...prev, [slot]: item.id }
    );
    setEditingOutfitId(null);
    setActiveView('builder');
  };

  const handleLoadOutfitIntoBuilder = (outfit: Outfit) => {
    setBuilderSlots({
      outerwear: outfit.slots.outerwear,
      top: outfit.slots.top,
      bottom: outfit.slots.bottom,
      shoes: outfit.slots.shoes,
      accessories: [...outfit.slots.accessories],
    });
    setEditingOutfitId(outfit.id);
    setBuilderResetKey((k) => k + 1);
    setActiveView('builder');
  };

  const handleOpenItemIdsInBuilder = (itemIds: string[]) => {
    setBuilderSlots(itemIdsToSlots(itemIds, state.items));
    setEditingOutfitId(null);
    setBuilderResetKey((k) => k + 1);
    setActiveView('builder');
  };

  const handleStyleItemWithAI = (item: ClothingItem) => {
    setStylistAttachedIds([item.id]);
    setStylistPendingPrompt(`Style my ${item.name.toLowerCase()} into a complete outfit.`);
    setActiveView('stylist');
  };

  const handleRefineOutfitWithAI = (itemIds: string[]) => {
    setStylistAttachedIds(itemIds);
    setStylistPendingPrompt('Make this outfit more fashionable.');
    setActiveView('stylist');
  };

  const handlePlanOutfit = (outfitId: string) => {
    setPreselectedPlanOutfitId(outfitId);
    setActiveView('calendar');
  };

  const handleAppendStylistMessages = (msgs: StylistMessage[]) => {
    setState((prev) => ({
      ...prev,
      stylistHistory: [...prev.stylistHistory, ...msgs],
    }));
  };

  const handleMarkRecSaved = (messageId: string, recIndex: number, outfitId: string) => {
    setState((prev) => ({
      ...prev,
      stylistHistory: prev.stylistHistory.map((m) => {
        if (m.id !== messageId || !m.outfits) return m;
        return {
          ...m,
          outfits: m.outfits.map((rec, idx) =>
            idx === recIndex ? { ...rec, savedOutfitId: outfitId } : rec
          ),
        };
      }),
    }));
  };

  const handleCreateCollection = (col: OutfitCollection) => {
    setState((prev) => ({ ...prev, collections: [...prev.collections, col] }));
    showToast(`Created collection "${col.name}".`);
  };

  const handleUpdateCollection = (updated: OutfitCollection) => {
    setState((prev) => ({
      ...prev,
      collections: prev.collections.map((c) => (c.id === updated.id ? updated : c)),
    }));
  };

  const handleDeleteCollectionRequest = (colId: string) => {
    const target = state.collections.find((c) => c.id === colId);
    if (!target) return;
    setConfirmState({
      title: 'Delete collection?',
      description: `Delete "${target.name}"? Your saved outfits inside it will remain in your wardrobe.`,
      confirmLabel: 'Delete collection',
      destructive: true,
      onConfirm: () => {
        setState((prev) => ({
          ...prev,
          collections: prev.collections.filter((c) => c.id !== colId),
          outfits: prev.outfits.map((o) => ({
            ...o,
            collectionIds: o.collectionIds.filter((id) => id !== colId),
          })),
        }));
        setConfirmState(null);
      },
    });
  };

  const handleToggleOutfitInCollection = (outfitId: string, colId: string) => {
    setState((prev) => ({
      ...prev,
      outfits: prev.outfits.map((o) => {
        if (o.id !== outfitId) return o;
        const exists = o.collectionIds.includes(colId);
        return {
          ...o,
          collectionIds: exists
            ? o.collectionIds.filter((id) => id !== colId)
            : [...o.collectionIds, colId],
        };
      }),
    }));
  };

  const handleAddCalendarEntry = (entry: CalendarEntry) => {
    setState((prev) => ({ ...prev, calendarEntries: [...prev.calendarEntries, entry] }));
    showToast('Outfit planned on calendar.');
  };

  const handleToggleWorn = (entryId: string) => {
    setState((prev) => ({
      ...prev,
      calendarEntries: prev.calendarEntries.map((e) =>
        e.id === entryId ? { ...e, worn: !e.worn } : e
      ),
    }));
  };

  const handleDeleteCalendarEntry = (entryId: string) => {
    setState((prev) => ({
      ...prev,
      calendarEntries: prev.calendarEntries.filter((e) => e.id !== entryId),
    }));
  };

  const handleSaveProfile = (profile: StyleProfile) => {
    setState((prev) => ({ ...prev, styleProfile: profile }));
  };

  const handleRestoreBackup = (incoming: WardrobeState, mode: 'merge' | 'replace') => {
    setState((prev) => (mode === 'merge' ? mergeWardrobeStates(prev, incoming) : incoming));
  };

  const handleEraseAllRequest = () => {
    setConfirmState({
      title: 'Erase all local data?',
      description:
        'This permanently removes every uploaded photo, outfit, collection, calendar entry, and preference saved in this browser. Download a backup first if you want to keep anything.',
      confirmLabel: 'Erase everything',
      destructive: true,
      onConfirm: () => {
        setState(createEmptyWardrobeState());
        setBuilderSlots({ accessories: [] });
        setEditingOutfitId(null);
        setConfirmState(null);
        showToast('All local data erased.');
      },
    });
  };

  const currentMeta = VIEW_TITLES[activeView];

  if (!hydrated) {
    return (
      <div className="min-h-screen bg-[#F8F8F7] flex items-center justify-center">
        <span className="font-editorial text-2xl text-[#141413]">My Virtual Closet</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F8F7] text-[#141413] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-white border-r border-[#E5E5E2] z-30">
        <div className="px-6 py-7 border-b border-[#F0F0EE]">
          <button
            type="button"
            onClick={() => setActiveView('closet')}
            className="font-editorial text-[26px] font-semibold tracking-tight text-[#141413] leading-none text-left whitespace-nowrap"
          >
            My Virtual Closet
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Primary navigation">
          {NAV_ITEMS.slice(0, 6).map(({ id, label, icon: Icon }) => {
            const active = activeView === id;
            const count =
              id === 'closet'
                ? state.items.length
                : id === 'builder'
                  ? state.outfits.length
                  : id === 'collections'
                    ? state.collections.length
                    : null;

            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveView(id)}
                className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#141413] text-white font-medium'
                    : 'text-[#5C5C58] hover:bg-[#F0F0EE] hover:text-[#141413]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4 stroke-[1.75]" />
                  {label}
                </span>
                {count !== null && (
                  <span className={`text-xs tabular-nums ${active ? 'text-white/70' : 'text-[#8C8C87]'}`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#F0F0EE] space-y-1.5">
          <PWAInstallButton variant="sidebar" />
          <button
            type="button"
            onClick={() => setAiModalOpen(true)}
            className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm rounded-lg text-[#5C5C58] hover:bg-[#F0F0EE] hover:text-[#141413] transition-colors whitespace-nowrap"
          >
            <span className="flex items-center gap-3">
              <KeyRound className="w-4 h-4 stroke-[1.75]" />
              AI Connection
            </span>
            <span className="text-[11px] text-[#757570]">
              {aiConfig ? 'On' : 'Off'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView('storage')}
            className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-lg transition-colors whitespace-nowrap ${
              activeView === 'storage'
                ? 'bg-[#141413] text-white font-medium'
                : 'text-[#5C5C58] hover:bg-[#F0F0EE] hover:text-[#141413]'
            }`}
          >
            <HardDrive className="w-4 h-4 stroke-[1.75]" />
            Storage &amp; Backup
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Top Bar (compact 52px on mobile so header + bottom tab bar stay <= 15% of viewport height) */}
        <header className="sticky top-0 z-20 bg-[#F8F8F7]/92 backdrop-blur-md border-b border-[#E5E5E2] px-4 sm:px-8 h-[52px] lg:h-[76px] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-editorial text-xl lg:text-3xl font-medium text-[#141413] truncate leading-tight">
              <span className="lg:hidden">My Virtual Closet</span>
              <span className="hidden lg:inline">{currentMeta.title}</span>
            </h1>
            <p className="hidden lg:block text-xs text-[#757570] truncate mt-0.5">
              {currentMeta.subtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="min-h-[38px] px-3.5 sm:px-4 inline-flex items-center gap-1.5 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Add Items</span>
          </button>
        </header>

        {/* Storage Error Alert */}
        {storageError && (
          <div className="mx-4 sm:mx-8 mt-4 flex items-start gap-2.5 px-4 py-3 rounded-lg bg-[#FDF2F4] border border-[#EBCAD1] text-xs text-[#6B2737]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{storageError}</span>
          </div>
        )}

        {/* Active View */}
        <main className="flex-1 px-4 sm:px-8 py-6 pb-24 lg:pb-12 max-w-[1400px] w-full mx-auto">
          <div className="lg:hidden mb-5">
            <h2 className="font-editorial text-2xl font-medium text-[#141413]">{currentMeta.title}</h2>
            <p className="text-xs text-[#757570] mt-0.5">{currentMeta.subtitle}</p>
          </div>

          {activeView === 'closet' && (
            <ClosetView
              items={state.items}
              hasSampleItems={hasSampleItems}
              pendingBulkSession={bulkSession}
              onOpenUpload={() => setUploadOpen(true)}
              onOpenBulkImport={() => setBulkOpen(true)}
              onSelectItem={(item) => setSelectedItemId(item.id)}
              onToggleFavorite={handleToggleItemFavorite}
              onRemoveSamples={handleRemoveSamplesRequest}
            />
          )}

          {activeView === 'builder' && (
            <OutfitBuilderView
              key={builderResetKey}
              items={state.items}
              outfits={state.outfits}
              collections={state.collections}
              draftSlots={builderSlots}
              editingOutfitId={editingOutfitId}
              onChangeDraftSlots={setBuilderSlots}
              onClearEditing={() => setEditingOutfitId(null)}
              onSaveOutfit={handleSaveOutfit}
              onLoadOutfitIntoBuilder={handleLoadOutfitIntoBuilder}
              onDeleteOutfit={handleDeleteOutfitRequest}
              onToggleFavoriteOutfit={handleToggleFavoriteOutfit}
              onRefineWithAI={handleRefineOutfitWithAI}
              onPlanOutfit={handlePlanOutfit}
            />
          )}

          {activeView === 'stylist' && (
            <StylistView
              items={state.items}
              wearCounts={wearCounts}
              styleProfile={state.styleProfile}
              messages={state.stylistHistory}
              attachedItemIds={stylistAttachedIds}
              pendingPrompt={stylistPendingPrompt}
              aiConfig={aiConfig}
              onOpenAIConnection={() => setAiModalOpen(true)}
              onClearPendingPrompt={() => setStylistPendingPrompt(null)}
              onClearAttached={() => setStylistAttachedIds([])}
              onAppendMessages={handleAppendStylistMessages}
              onMarkOutfitSaved={handleMarkRecSaved}
              onClearHistory={() => setState((prev) => ({ ...prev, stylistHistory: [] }))}
              onSaveOutfit={handleSaveOutfit}
              onOpenInBuilder={handleOpenItemIdsInBuilder}
              onPlanOutfit={handlePlanOutfit}
            />
          )}

          {activeView === 'calendar' && (
            <CalendarView
              items={state.items}
              outfits={state.outfits}
              entries={state.calendarEntries}
              preselectedOutfitId={preselectedPlanOutfitId}
              onClearPreselectedOutfit={() => setPreselectedPlanOutfitId(null)}
              onAddEntry={handleAddCalendarEntry}
              onToggleWorn={handleToggleWorn}
              onDeleteEntry={handleDeleteCalendarEntry}
            />
          )}

          {activeView === 'collections' && (
            <CollectionsView
              items={state.items}
              outfits={state.outfits}
              collections={state.collections}
              onCreateCollection={handleCreateCollection}
              onUpdateCollection={handleUpdateCollection}
              onDeleteCollection={handleDeleteCollectionRequest}
              onToggleOutfitInCollection={handleToggleOutfitInCollection}
              onToggleFavoriteOutfit={handleToggleFavoriteOutfit}
              onOpenOutfitInBuilder={handleLoadOutfitIntoBuilder}
              onSelectItem={(item) => setSelectedItemId(item.id)}
            />
          )}

          {activeView === 'profile' && (
            <StyleProfileView
              profile={state.styleProfile}
              onSaveProfile={handleSaveProfile}
            />
          )}

          {activeView === 'storage' && (
            <StorageBackupView
              state={state}
              onRestoreBackup={handleRestoreBackup}
              onUpdateItems={(items) => setState((prev) => ({ ...prev, items }))}
              onRemoveSamples={handleRemoveSamplesRequest}
              onRequestEraseAll={handleEraseAllRequest}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (compact 56px height) */}
      <nav
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-[56px] bg-white/95 backdrop-blur-md border-t border-[#E5E5E2] grid grid-cols-5 items-center"
        aria-label="Mobile navigation"
      >
        {[
          { id: 'closet' as ActiveView, label: 'Closet', icon: Shirt },
          { id: 'builder' as ActiveView, label: 'Builder', icon: Layers },
          { id: 'stylist' as ActiveView, label: 'Stylist', icon: MessageSquare },
          { id: 'calendar' as ActiveView, label: 'Calendar', icon: Calendar },
        ].map(({ id, label, icon: Icon }) => {
          const active = activeView === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveView(id);
                setMoreSheetOpen(false);
              }}
              className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-[#141413]' : 'text-[#757570]'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'stroke-[2.25]' : 'stroke-[1.6]'}`} />
              <span className="text-[10px] font-medium leading-none">{label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreSheetOpen(true)}
          className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
            ['collections', 'profile', 'storage'].includes(activeView)
              ? 'text-[#141413]'
              : 'text-[#757570]'
          }`}
        >
          <MoreHorizontal className="w-5 h-5 stroke-[1.75]" />
          <span className="text-[10px] font-medium leading-none">More</span>
        </button>
      </nav>

      {/* Mobile More Bottom Sheet */}
      {moreSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 bg-[#141413]/45 backdrop-blur-[2px] flex items-end"
          onClick={() => setMoreSheetOpen(false)}
        >
          <div
            className="w-full bg-white rounded-t-2xl p-5 space-y-2 animate-panel-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#F0F0EE]">
              <span className="font-editorial text-xl font-medium text-[#141413]">More</span>
              <button
                type="button"
                onClick={() => setMoreSheetOpen(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#757570]"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {[
              { id: 'collections' as ActiveView, label: 'Favorites & Collections', icon: Heart },
              { id: 'profile' as ActiveView, label: 'Personal Style Profile', icon: User },
              { id: 'storage' as ActiveView, label: 'Storage & Backup', icon: HardDrive },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActiveView(id);
                  setMoreSheetOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-sm font-medium transition-colors ${
                  activeView === id
                    ? 'bg-[#141413] text-white'
                    : 'text-[#141413] hover:bg-[#F0F0EE]'
                }`}
              >
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
            <div className="pt-2 border-t border-[#F0F0EE] space-y-2">
              <button
                type="button"
                onClick={() => {
                  setMoreSheetOpen(false);
                  setAiModalOpen(true);
                }}
                className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl text-sm font-medium text-[#141413] hover:bg-[#F0F0EE] transition-colors"
              >
                <span className="flex items-center gap-3">
                  <KeyRound className="w-4 h-4" />
                  AI Connection
                </span>
                <span className="text-xs text-[#757570]">{aiConfig ? 'Connected' : 'Offline only'}</span>
              </button>
              <PWAInstallButton variant="sidebar" />
            </div>
          </div>
        </div>
      )}

      {/* Multi-Photo Upload + Free Local Auto-Tagging / Opt-In AI Modal */}
      <UploadModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        onSaveItems={handleAddItems}
        aiConfig={aiConfig}
        onOpenAIConnection={() => setAiModalOpen(true)}
      />

      {/* Sequential AI-Powered Bulk Import Modal */}
      <BulkImportModal
        open={bulkOpen}
        existingItems={state.items}
        initialSession={bulkSession}
        aiConfig={aiConfig}
        onOpenAIConnection={() => setAiModalOpen(true)}
        onSessionChange={setBulkSession}
        onSaveItems={handleAddItems}
        onClose={() => setBulkOpen(false)}
      />

      {/* Offline Connectivity Banner */}
      <OfflineIndicator />

      {/* Item Detail & Edit Drawer */}
      <ItemDetailModal
        item={selectedItem}
        wearCount={selectedItem ? wearCounts[selectedItem.id] || 0 : 0}
        outfitCount={selectedItem ? outfitCounts[selectedItem.id] || 0 : 0}
        aiConfig={aiConfig}
        onOpenAIConnection={() => setAiModalOpen(true)}
        onClose={() => setSelectedItemId(null)}
        onUpdate={handleUpdateItem}
        onDelete={handleDeleteItemRequest}
        onAddToBuilder={handleAddItemToBuilder}
        onStyleWithAI={handleStyleItemWithAI}
      />

      {/* Private Cloudflare Worker AI Connection Modal */}
      <AIConnectionModal
        open={aiModalOpen}
        workerUrl={workerUrl}
        accessToken={accessToken}
        onClose={() => setAiModalOpen(false)}
        onConnect={(url, token) => {
          setWorkerUrl(url);
          saveWorkerUrl(url);
          setAccessToken(token);
          showToast('Qwen AI connected for this tab session.');
        }}
        onDisconnect={() => {
          setAccessToken('');
          showToast('Disconnected — offline tools active.');
        }}
      />

      {/* Accessible Confirmation Modal */}
      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        description={confirmState?.description || ''}
        confirmLabel={confirmState?.confirmLabel}
        destructive={confirmState?.destructive}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />

      {/* Quiet Toast Feedback */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-lg bg-[#141413] text-white text-xs font-medium shadow-lg flex items-center gap-2 whitespace-nowrap animate-panel-in"
        >
          <Check className="w-3.5 h-3.5" />
          {toast}
        </div>
      )}
    </div>
  );
}
