"use client";

import { useOnlineStatus } from "@/lib/use-online-status";
import { useOfflineSync } from "@/lib/offline-sync-context";
import { useLocale } from "@/i18n/locale-context";

export function OfflineBanner(): JSX.Element | null {
  const isOnline = useOnlineStatus();
  const { pendingCount, isSyncing, syncNow } = useOfflineSync();
  const { t } = useLocale();

  if (isOnline && pendingCount === 0) {
    return null;
  }

  return (
    <div className="bg-amber-500 text-amber-950 text-sm font-medium px-4 py-2 flex items-center justify-center gap-3">
      <span>{isOnline ? null : t("offline.banner")}</span>
      {pendingCount > 0 ? (
        <span className="flex items-center gap-2">
          <span className="bg-amber-700 text-white rounded-full px-2 py-0.5 text-xs">
            {pendingCount} {t("offline.pending")}
          </span>
          {isOnline ? (
            <button
              type="button"
              onClick={() => syncNow()}
              disabled={isSyncing}
              className="underline hover:no-underline disabled:opacity-60"
            >
              {isSyncing ? t("offline.syncing") : t("offline.syncNow")}
            </button>
          ) : null}
        </span>
      ) : null}
    </div>
  );
}
