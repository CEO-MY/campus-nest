"use client";

import { useEffect, useState } from "react";
import { AppIcon } from "@/components/AppIcon";

export function PwaOfflineHelper() {
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV === "development") {
      return;
    }

    // Register Service Worker
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js")
        .catch((err) => console.warn("SW registration skipped:", err));
    }

    const updateStatus = () => {
      setIsOffline(!navigator.onLine);
    };

    updateStatus();
    window.addEventListener("online", updateStatus);
    window.addEventListener("offline", updateStatus);

    return () => {
      window.removeEventListener("online", updateStatus);
      window.removeEventListener("offline", updateStatus);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 z-[100] max-w-md mx-auto bg-primary-container text-secondary-fixed px-4 py-2.5 rounded-xl shadow-2xl border border-secondary/40 flex items-center justify-between gap-2 text-xs font-label-mono">
      <div className="flex items-center gap-2 min-w-0">
        <AppIcon name="wifi_off" className="text-[16px] text-secondary-fixed animate-pulse shrink-0" />
        <span className="truncate">
          Offline Mode — Showing saved hostels while you&apos;re offline
        </span>
      </div>
      <span className="px-1.5 py-0.5 rounded bg-secondary/30 text-[10px] font-bold uppercase shrink-0">
        Saved
      </span>
    </div>
  );
}
