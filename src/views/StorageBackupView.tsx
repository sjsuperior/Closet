import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Upload,
  Trash2,
  AlertCircle,
  Check,
  HardDrive,
  FileSpreadsheet,
  BookOpen,
} from 'lucide-react';
import type { ClothingItem, WardrobeState } from '../types/wardrobe';
import {
  exportWardrobeBackup,
  getStorageStats,
  parseBackupFile,
  type StorageStats,
} from '../lib/storage';
import {
  exportClosetCsv,
  exportPrintableLookbookHtml,
  parseClosetCsv,
  type CsvImportPreview,
} from '../lib/catalogExport';
import { formatBytes } from '../lib/imageUtils';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface StorageBackupViewProps {
  state: WardrobeState;
  onRestoreBackup: (incoming: WardrobeState, mode: 'merge' | 'replace') => void;
  onUpdateItems: (items: ClothingItem[]) => void;
  onRemoveSamples: () => void;
  onRequestEraseAll: () => void;
}

export function StorageBackupView({
  state,
  onRestoreBackup,
  onUpdateItems,
  onRemoveSamples,
  onRequestEraseAll,
}: StorageBackupViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [pendingRestore, setPendingRestore] = useState<WardrobeState | null>(null);
  const [pendingCsv, setPendingCsv] = useState<CsvImportPreview | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    void getStorageStats(state).then(setStats);
  }, [state]);

  const handleExport = () => {
    try {
      exportWardrobeBackup(state);
      setStatusMessage({
        type: 'ok',
        text: 'Backup file downloaded! Keep it somewhere safe (like your computer or personal Google Drive).',
      });
    } catch {
      setStatusMessage({ type: 'error', text: 'Could not export backup file.' });
    }
  };

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    setStatusMessage(null);
    try {
      const text = await file.text();
      const parsed = parseBackupFile(text);
      setPendingRestore(parsed);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not read that backup file.',
      });
    }
  };

  const applyRestore = (mode: 'merge' | 'replace') => {
    if (!pendingRestore) return;
    onRestoreBackup(pendingRestore, mode);
    setStatusMessage({
      type: 'ok',
      text:
        mode === 'merge'
          ? `Merged ${pendingRestore.items.length} items and ${pendingRestore.outfits.length} outfits into your closet.`
          : `Restored backup with ${pendingRestore.items.length} items and ${pendingRestore.outfits.length} outfits.`,
    });
    setPendingRestore(null);
  };

  const handleExportCsv = () => {
    try {
      exportClosetCsv(state.items);
      setStatusMessage({
        type: 'ok',
        text: 'Spreadsheet downloaded! Open the .csv file in Excel, Google Sheets, or Numbers to read or edit your closet details.',
      });
    } catch {
      setStatusMessage({ type: 'error', text: 'Could not export spreadsheet.' });
    }
  };

  const handleCsvFileSelected = async (file: File | null) => {
    if (!file) return;
    setStatusMessage(null);
    setPendingRestore(null);
    try {
      const text = await file.text();
      const preview = parseClosetCsv(text, state.items);
      setPendingCsv(preview);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not read that spreadsheet file.',
      });
    }
  };

  const applyCsvImport = () => {
    if (!pendingCsv) return;
    onUpdateItems(pendingCsv.items);
    setStatusMessage({
      type: 'ok',
      text: `Spreadsheet applied: ${pendingCsv.updatedCount} updated (photos kept) and ${pendingCsv.addedCount} added as new.`,
    });
    setPendingCsv(null);
  };

  const handleExportLookbook = () => {
    try {
      exportPrintableLookbookHtml(state);
      setStatusMessage({
        type: 'ok',
        text: 'Photo lookbook downloaded! Open the .html file in your browser or Microsoft Word to view all photos and details, or save as PDF.',
      });
    } catch {
      setStatusMessage({ type: 'error', text: 'Could not export photo lookbook.' });
    }
  };

  const hasSamples = state.items.some((i) => i.isSample);

  return (
    <div className="max-w-3xl space-y-6 animate-panel-in">
      {/* Live Storage Overview */}
      <section className="bg-white border border-[#E5E5E2] rounded-xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E5E2] pb-4">
          <div>
            <h2 className="font-editorial text-3xl font-medium text-[#141413]">Storage &amp; Backup</h2>
            <p className="text-sm text-[#5C5C58] mt-1">
              Everything is saved directly in this browser for free — no server, account, or paid database required.
            </p>
          </div>
          <HardDrive className="w-5 h-5 text-[#757570] shrink-0 mt-1" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-[#F8F8F7] rounded-lg px-3.5 py-3">
            <div className="text-xl font-semibold text-[#141413] tabular-nums">{state.items.length}</div>
            <div className="text-[11px] text-[#757570]">Clothing items</div>
          </div>
          <div className="bg-[#F8F8F7] rounded-lg px-3.5 py-3">
            <div className="text-xl font-semibold text-[#141413] tabular-nums">{state.outfits.length}</div>
            <div className="text-[11px] text-[#757570]">Saved outfits</div>
          </div>
          <div className="bg-[#F8F8F7] rounded-lg px-3.5 py-3">
            <div className="text-xl font-semibold text-[#141413] tabular-nums">{state.collections.length}</div>
            <div className="text-[11px] text-[#757570]">Collections</div>
          </div>
          <div className="bg-[#F8F8F7] rounded-lg px-3.5 py-3">
            <div className="text-xl font-semibold text-[#141413] tabular-nums">
              {stats ? formatBytes(stats.dataBytes) : '—'}
            </div>
            <div className="text-[11px] text-[#757570]">Wardrobe size</div>
          </div>
        </div>

        {stats && (
          <p className="text-xs text-[#757570] tabular-nums">
            Storage engine: {stats.storageType}
            {stats.quotaBytes ? ` · Estimated browser allowance: ${formatBytes(stats.quotaBytes)}` : ''}
          </p>
        )}

        {statusMessage && (
          <div
            className={`flex items-start gap-2.5 px-3.5 py-3 rounded-lg text-xs border ${
              statusMessage.type === 'ok'
                ? 'bg-[#F1F6F3] border-[#CFE0D5] text-[#2F5740]'
                : 'bg-[#FDF2F4] border-[#EBCAD1] text-[#6B2737]'
            }`}
          >
            {statusMessage.type === 'ok' ? (
              <Check className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-3 pt-1">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] transition-colors"
          >
            <Download className="w-4 h-4" />
            Download Backup (.json)
          </button>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              void handleFileSelected(e.target.files?.[0] || null);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#141413] bg-white border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] transition-colors"
          >
            <Upload className="w-4 h-4" />
            Restore from Backup
          </button>

          <PWAInstallButton variant="card" />
        </div>

        {pendingRestore && (
          <div className="bg-[#F8F8F7] border border-[#141413] rounded-xl p-4 space-y-3 animate-panel-in">
            <h3 className="text-sm font-semibold text-[#141413]">Ready to restore backup</h3>
            <p className="text-xs text-[#5C5C58] tabular-nums">
              This file contains {pendingRestore.items.length} clothing item
              {pendingRestore.items.length === 1 ? '' : 's'}, {pendingRestore.outfits.length} saved outfit
              {pendingRestore.outfits.length === 1 ? '' : 's'}, and {pendingRestore.collections.length} collection
              {pendingRestore.collections.length === 1 ? '' : 's'}.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => applyRestore('merge')}
                className="px-4 py-2 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28]"
              >
                Merge with current closet
              </button>
              <button
                type="button"
                onClick={() => applyRestore('replace')}
                className="px-4 py-2 text-xs font-medium text-[#6B2737] border border-[#EBCAD1] bg-white rounded-lg hover:bg-[#FDF2F4]"
              >
                Replace everything
              </button>
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="px-3 py-2 text-xs text-[#5C5C58] hover:text-[#141413]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Readable Spreadsheet & Visual Lookbook */}
      <section className="bg-white border border-[#E5E5E2] rounded-xl p-6 space-y-4">
        <div className="border-b border-[#E5E5E2] pb-3.5">
          <h3 className="font-editorial text-2xl font-medium text-[#141413]">
            Readable Files (Excel &amp; Word / PDF)
          </h3>
          <p className="text-sm text-[#5C5C58] mt-1">
            Keep a human-readable copy of your closet on your computer, Google Drive, or OneDrive — and upload your spreadsheet back anytime to update details or add new pieces.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[#F8F8F7] border border-[#E5E5E2] rounded-xl p-4 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#141413]">
                <FileSpreadsheet className="w-4 h-4 text-[#5C5C58]" />
                Spreadsheet (.csv)
              </div>
              <p className="text-xs text-[#5C5C58] leading-relaxed">
                Opens in <strong>Excel</strong>, <strong>Google Sheets</strong>, or <strong>Numbers</strong> with columns for Name, Category, Color, Size, Pattern, Material, Brand, Seasons, Occasions, and Notes. Re-uploading matches by ID so your saved photos stay intact.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Export Spreadsheet
              </button>
              <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                className="hidden"
                onChange={(e) => {
                  void handleCsvFileSelected(e.target.files?.[0] || null);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => csvInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#141413] bg-white border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Spreadsheet
              </button>
            </div>
          </div>

          <div className="bg-[#F8F8F7] border border-[#E5E5E2] rounded-xl p-4 flex flex-col justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#141413]">
                <BookOpen className="w-4 h-4 text-[#5C5C58]" />
                Photo Lookbook (.html)
              </div>
              <p className="text-xs text-[#5C5C58] leading-relaxed">
                A visual catalog with <strong>every clothing photo</strong> plus its name, size, color, brand, and notes. Open it in your browser to print or save as a PDF, or open directly in <strong>Microsoft Word</strong>.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={handleExportLookbook}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#141413] bg-white border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Export Photo Lookbook
              </button>
            </div>
          </div>
        </div>

        {pendingCsv && (
          <div className="bg-[#F8F8F7] border border-[#141413] rounded-xl p-4 space-y-3 animate-panel-in">
            <h4 className="text-sm font-semibold text-[#141413]">Ready to import spreadsheet</h4>
            <p className="text-xs text-[#5C5C58] tabular-nums">
              {pendingCsv.updatedCount} existing item{pendingCsv.updatedCount === 1 ? '' : 's'} will be updated (keeping their saved photos) and{' '}
              {pendingCsv.addedCount} new item{pendingCsv.addedCount === 1 ? '' : 's'} will be added
              {pendingCsv.skippedRows > 0 ? ` (${pendingCsv.skippedRows} empty row${pendingCsv.skippedRows === 1 ? '' : 's'} skipped)` : ''}.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={applyCsvImport}
                className="px-4 py-2 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28]"
              >
                Apply Spreadsheet Changes
              </button>
              <button
                type="button"
                onClick={() => setPendingCsv(null)}
                className="px-3 py-2 text-xs text-[#5C5C58] hover:text-[#141413]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Free Static PWA & Optional AI */}
      <section className="bg-white border border-[#E5E5E2] rounded-xl p-6 space-y-3">
        <h3 className="font-editorial text-2xl font-medium text-[#141413]">
          100% Free Hosting &amp; Optional AI
        </h3>
        <ul className="space-y-2.5 text-sm text-[#5C5C58] leading-relaxed list-disc pl-5">
          <li>
            <strong className="font-medium text-[#141413]">Photo Auto-Tagging:</strong> By default, uploading a photo runs a free in-browser color and filename analyzer — nothing leaves your device. If you connect your private Cloudflare Worker, you can click <em>Identify with AI</em> on any individual photo for richer suggestions.
          </li>
          <li>
            <strong className="font-medium text-[#141413]">Offline Stylist &amp; Optional Qwen AI:</strong> The built-in Smart Offline Stylist runs locally anytime and never sends your closet anywhere. When connected via <em>AI Connection</em>, you can switch to Qwen AI for conversational styling, outfit ideas from a compact subset of text labels (no closet photos), or inspiration photo analysis.
          </li>
          <li>
            <strong className="font-medium text-[#141413]">Private Session Security:</strong> Your personal access token stays in temporary tab memory only and is never saved in GitHub, browser storage, or backup files.
          </li>
        </ul>
      </section>

      {/* Plain-English Browser Storage Guide */}
      <section className="bg-white border border-[#E5E5E2] rounded-xl p-6 space-y-3">
        <h3 className="font-editorial text-2xl font-medium text-[#141413]">
          Where Your Closet Is Saved
        </h3>
        <ul className="space-y-2.5 text-sm text-[#5C5C58] leading-relaxed list-disc pl-5">
          <li>
            <strong className="font-medium text-[#141413]">Restarting your computer is completely safe:</strong> Your photos, outfits, notes, and sizes stay saved in this browser&apos;s permanent local storage after restarts or closing the tab.
          </li>
          <li>
            <strong className="font-medium text-[#141413]">Not saved to GitHub:</strong> GitHub only stores the website itself, never your personal clothes or photos. Only you can see them on this device.
          </li>
          <li>
            <strong className="font-medium text-[#141413]">Keep a backup file for peace of mind:</strong> Clearing browser site data/cookies, uninstalling the browser, or switching devices will not carry your closet over — save the <strong>Full Backup (.json)</strong> file (includes all photos + outfits) to Google Drive or your computer whenever you add a batch of clothes.
          </li>
        </ul>
      </section>

      {/* Cleanup actions */}
      <section className="bg-white border border-[#E5E5E2] rounded-xl p-6 space-y-4">
        <h3 className="text-sm font-semibold text-[#141413]">Manage Data</h3>
        <div className="flex flex-wrap items-center gap-3">
          {hasSamples && (
            <button
              type="button"
              onClick={onRemoveSamples}
              className="px-4 py-2 text-xs font-medium text-[#141413] border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] transition-colors"
            >
              Remove sample starter items
            </button>
          )}
          <button
            type="button"
            onClick={onRequestEraseAll}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#6B2737] border border-[#EBCAD1] rounded-lg hover:bg-[#FDF2F4] transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Erase all local data
          </button>
        </div>
      </section>
    </div>
  );
}
