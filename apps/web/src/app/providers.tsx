"use client";

import type { ReactNode } from "react";
import { LocaleProvider } from "@/i18n/locale-context";
import { AuthProvider } from "@/lib/auth-context";
import { HotelProvider } from "@/lib/hotel-context";
import { OfflineSyncProvider } from "@/lib/offline-sync-context";

export function Providers({ children }: { children: ReactNode }): JSX.Element {
  return (
    <LocaleProvider>
      <AuthProvider>
        <HotelProvider>
          <OfflineSyncProvider>{children}</OfflineSyncProvider>
        </HotelProvider>
      </AuthProvider>
    </LocaleProvider>
  );
}
