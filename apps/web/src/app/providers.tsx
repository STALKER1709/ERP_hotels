"use client";

import type { ReactNode } from "react";
import { LocaleProvider } from "@/i18n/locale-context";
import { AuthProvider } from "@/lib/auth-context";
import { HotelProvider } from "@/lib/hotel-context";

export function Providers({ children }: { children: ReactNode }): JSX.Element {
  return (
    <LocaleProvider>
      <AuthProvider>
        <HotelProvider>{children}</HotelProvider>
      </AuthProvider>
    </LocaleProvider>
  );
}
