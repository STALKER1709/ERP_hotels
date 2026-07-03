"use client";

import { useOnlineStatus } from "@/lib/use-online-status";
import { useLocale } from "@/i18n/locale-context";

export function OfflineBanner(): JSX.Element | null {
  const isOnline = useOnlineStatus();
  const { t } = useLocale();

  if (isOnline) {
    return null;
  }

  return (
    <div className="bg-amber-500 text-amber-950 text-sm font-medium px-4 py-2 text-center">
      {t("offline.banner")}
    </div>
  );
}
