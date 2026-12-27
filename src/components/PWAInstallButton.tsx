import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'card';
}

export function PWAInstallButton({ variant = 'sidebar' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'card'
            ? 'inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] transition-colors whitespace-nowrap'
            : 'w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium text-[#141413] bg-[#F0F0EE] hover:bg-[#E5E5E2] rounded-lg transition-colors whitespace-nowrap'
        }
      >
        <Download className="w-4 h-4 stroke-[1.75]" />
        Install App
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={
            variant === 'card'
              ? 'inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#141413] bg-white border border-[#E5E5E2] rounded-lg hover:bg-[#F0F0EE] transition-colors whitespace-nowrap'
              : 'w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium text-[#141413] bg-[#F0F0EE] hover:bg-[#E5E5E2] rounded-lg transition-colors whitespace-nowrap'
          }
        >
          <Download className="w-4 h-4 stroke-[1.75]" />
          Install on iPhone
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141413]/45 backdrop-blur-[2px]"
            role="dialog"
            aria-modal="true"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm bg-white border border-[#E5E5E2] rounded-xl p-6 space-y-4 shadow-xl animate-panel-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h3 className="font-editorial text-2xl font-medium text-[#141413]">
                  Install on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 text-[#757570] hover:text-[#141413]"
                  aria-label="Close instructions"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="text-sm text-[#5C5C58] space-y-2 list-decimal pl-5 leading-relaxed">
                <li>Tap the <strong className="font-medium text-[#141413]">Share</strong> icon in Safari&apos;s toolbar.</li>
                <li>Scroll down and tap <strong className="font-medium text-[#141413]">Add to Home Screen</strong>.</li>
                <li>Tap <strong className="font-medium text-[#141413]">Add</strong> to launch My Virtual Closet like a native app.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 text-sm font-medium text-white bg-[#141413] rounded-lg hover:bg-[#2A2A28] transition-colors"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
