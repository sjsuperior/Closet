import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-16 lg:bottom-5 left-4 z-40 inline-flex items-center gap-2 rounded-lg bg-[#141413] text-white px-3.5 py-2 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline mode — your saved closet still works.</span>
    </div>
  );
}
