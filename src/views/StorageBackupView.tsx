import { useEffect, useRef, useState } from 'react';
import { Download, Upload, Trash2, AlertCircle, Check, HardDrive } from 'lucide-react';
import type { WardrobeState } from '../types/wardrobe';
import {
  exportWardrobeBackup,
  getStorageStats,
  parseBackupFile,
  type StorageStats,
} from '../lib/storage';
import { formatBytes } from '../lib/imageUtils';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface StorageBackupViewProps {
  state: WardrobeState;
  onRestoreBackup: (incoming: WardrobeState, mode: 'merge' | 'replace') => void;
  onRemoveSamples: () => void;
  onRequestEraseAll: () => void;
}

export function StorageBackupView({
  state,
  onRestoreBackup,
  onRemoveSamples,
  onRequestEraseAll,
}: StorageBackupViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [stats, setStats] = useState<StorageStats | null>(null);
  const [pendingRestore, setPendingRestore] = useState<WardrobeState | null>(null);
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

      {/* Free Static PWA Alternatives */}
      <section className="bg-white border border-[#E5E5E2] rounded-xl p-6 space-y-3">
        <h3 className="font-editorial text-2xl font-medium text-[#141413]">
          100% Free, Zero-Backend Features
        </h3>
        <ul className="space-y-2.5 text-sm text-[#5C5C58] leading-relaxed list-disc pl-5">
          <li>
            <strong className="font-medium text-[#141413]">Photo Auto-Tagging (non-AI alternative):</strong> Cloud AI image recognition requires a backend server and API billing, so it was removed. Instead, uploading a photo runs a free in-browser analyzer that samples the garment&apos;s dominant color and reads keywords from the filename. Every detail stays editable.
          </li>
          <li>
            <strong className="font-medium text-[#141413]">Smart Offline Stylist (non-AI alternative):</strong> Cloud AI chat was replaced with a free built-in styling engine that runs locally in your browser. It reads your prompt, checks color harmony, seasonality, occasion, weather, and your Style Profile, and only uses clothes you actually own.
          </li>
          <li>
            <strong className="font-medium text-[#141413]">GitHub Pages Ready &amp; Installable:</strong> There are no servers, databases, or paid Google Cloud dependencies. You can host it free forever on GitHub Pages and install it offline on your phone or computer.
          </li>
        </ul>
      </section>

      {/* Plain-English Browser Storage Limitations */}
      <section className="bg-white border border-[#E5E5E2] rounded-xl p-6 space-y-3">
        <h3 className="font-editorial text-2xl font-medium text-[#141413]">
          Limitations of Free Browser Storage
        </h3>
        <ul className="space-y-2.5 text-sm text-[#5C5C58] leading-relaxed list-disc pl-5">
          <li>
            <strong className="font-medium text-[#141413]">Stays on this device only:</strong> Items added on your phone will not automatically appear on your laptop. Use Download Backup and Restore from Backup to move them anytime.
          </li>
          <li>
            <strong className="font-medium text-[#141413]">Clearing browser data deletes your closet:</strong> Removing site data/cookies in browser settings wipes local IndexedDB storage unless you exported a backup.
          </li>
          <li>
            <strong className="font-medium text-[#141413]">Private/Incognito mode is temporary:</strong> Incognito windows erase browser storage when closed.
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
