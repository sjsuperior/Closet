import { useState, useEffect } from 'react';
import { X, Eye, EyeOff, Check, AlertCircle, Shield, Loader2, Copy } from 'lucide-react';
import { getCurrentOrigin, testWorkerHealth, validateWorkerUrl } from '../lib/aiWorkerClient';

interface AIConnectionModalProps {
  open: boolean;
  workerUrl: string;
  accessToken: string;
  onClose: () => void;
  onConnect: (workerUrl: string, accessToken: string) => void;
  onDisconnect: () => void;
}

export function AIConnectionModal({
  open,
  workerUrl,
  accessToken,
  onClose,
  onConnect,
  onDisconnect,
}: AIConnectionModalProps) {
  const [urlInput, setUrlInput] = useState(workerUrl);
  const [tokenInput, setTokenInput] = useState(accessToken);
  const [showToken, setShowToken] = useState(false);
  const [testing, setTesting] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);
  const [status, setStatus] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const currentOrigin = getCurrentOrigin();

  useEffect(() => {
    if (open) {
      setUrlInput(workerUrl);
      setTokenInput(accessToken);
      setStatus(null);
    }
  }, [open, workerUrl, accessToken]);

  if (!open) return null;

  const isConnected = Boolean(workerUrl && accessToken);

  const handleTest = async () => {
    setTesting(true);
    setStatus(null);
    const res = await testWorkerHealth(urlInput);
    setStatus({ type: res.ok ? 'ok' : 'error', text: res.message });
    setTesting(false);
  };

  const handleSaveConnect = () => {
    const check = validateWorkerUrl(urlInput);
    if (!check.valid) {
      setStatus({ type: 'error', text: check.error || 'Please enter a valid HTTPS Worker URL.' });
      return;
    }
    if (!tokenInput.trim()) {
      setStatus({ type: 'error', text: 'Please enter your personal access token.' });
      return;
    }
    onConnect(check.normalized, tokenInput.trim());
    setStatus({ type: 'ok', text: 'Connected for this browser tab session.' });
    setTimeout(onClose, 500);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#141413]/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-connection-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-xl border border-[#E5E5E2] overflow-hidden shadow-2xl animate-panel-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-[#E5E5E2]">
          <div>
            <h2 id="ai-connection-title" className="font-editorial text-2xl font-medium text-[#141413]">
              AI Connection
            </h2>
            <p className="text-xs text-[#757570] mt-0.5">
              Optional link to your private Cloudflare Worker (Qwen vision).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[38px] min-h-[38px] flex items-center justify-center text-[#757570] hover:text-[#141413] rounded-lg hover:bg-[#F0F0EE]"
            aria-label="Close AI connection settings"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#F8F8F7] border border-[#E5E5E2] text-xs text-[#5C5C58] leading-relaxed">
            <Shield className="w-4 h-4 text-[#141413] shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-medium text-[#141413]">Privacy-first by design</p>
              <p>
                Your access token stays <strong className="font-medium text-[#141413]">only in temporary tab memory</strong> — never saved in GitHub, browser storage, or backup files. Photos and item notes are only sent when you explicitly tap an AI button.
              </p>
            </div>
          </div>

          <label className="block">
            <span className="block text-xs font-medium text-[#5C5C58] mb-1.5">
              Cloudflare Worker URL <span className="text-[#8C8C87] font-normal">(saved locally, not a secret)</span>
            </span>
            <div className="flex gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  setStatus(null);
                }}
                placeholder="https://my-virtual-closet-ai.your-name.workers.dev"
                className="flex-1 min-w-0 px-3 py-2 text-sm bg-white border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                autoComplete="off"
              />
              <button
                type="button"
                onClick={() => void handleTest()}
                disabled={testing || !urlInput.trim()}
                className="px-3 py-2 text-xs font-medium text-[#141413] border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] disabled:opacity-40 whitespace-nowrap inline-flex items-center gap-1.5"
              >
                {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Test
              </button>
            </div>
            {currentOrigin && (
              <div className="flex flex-wrap items-center justify-between gap-2 mt-1.5 text-[11px] text-[#757570]">
                <span className="break-all">
                  This site&apos;s origin: <strong className="font-medium text-[#4A4A46]">{currentOrigin}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(currentOrigin).then(() => {
                      setCopiedOrigin(true);
                      window.setTimeout(() => setCopiedOrigin(false), 1800);
                    });
                  }}
                  className="inline-flex items-center gap-1 font-medium text-[#141413] hover:text-[#6B2737] shrink-0"
                >
                  {copiedOrigin ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {copiedOrigin ? 'Copied' : 'Copy'}
                </button>
              </div>
            )}
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-[#5C5C58] mb-1.5">
              Personal Access Token <span className="text-[#8C8C87] font-normal">(session memory only)</span>
            </span>
            <div className="relative">
              <input
                type={showToken ? 'text' : 'password'}
                value={tokenInput}
                onChange={(e) => {
                  setTokenInput(e.target.value);
                  setStatus(null);
                }}
                placeholder="Paste your CLOSET_ACCESS_TOKEN"
                className="w-full pl-3 pr-10 py-2 text-sm bg-white border border-[#E5E5E2] rounded-lg focus:border-[#141413] outline-none"
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="button"
                onClick={() => setShowToken((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-[#757570] hover:text-[#141413]"
                aria-label={showToken ? 'Hide token' : 'Show token'}
              >
                {showToken ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-[#757570] mt-1">
              You will be asked to re-enter this token whenever you open a new tab or refresh the page.
            </p>
          </label>

          {status && (
            <div
              className={`flex items-start gap-2 px-3.5 py-2.5 rounded-lg text-xs border ${
                status.type === 'ok'
                  ? 'bg-[#F1F6F3] border-[#CFE0D5] text-[#2F5740]'
                  : 'bg-[#FDF2F4] border-[#EBCAD1] text-[#6B2737]'
              }`}
            >
              {status.type === 'ok' ? (
                <Check className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{status.text}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#F0F0EE]">
            {isConnected ? (
              <button
                type="button"
                onClick={() => {
                  onDisconnect();
                  setTokenInput('');
                  setStatus({ type: 'ok', text: 'Disconnected. Using free offline tools only.' });
                }}
                className="text-xs font-medium text-[#6B2737] hover:underline underline-offset-4"
              >
                Disconnect &amp; clear token
              </button>
            ) : (
              <span className="text-[11px] text-[#757570]">Offline stylist stays available anytime.</span>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-[#141413] border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSaveConnect}
                className="px-4 py-2 text-xs font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28]"
              >
                {isConnected ? 'Update' : 'Connect'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
