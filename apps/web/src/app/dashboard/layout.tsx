"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/i18n/locale-context";
import { NotificationsBell } from "@/components/notifications-bell";

const NAV_ITEMS = [
  { href: "/dashboard", labelKey: "nav.dashboard" as const },
  { href: "/dashboard/hotels", labelKey: "nav.hotels" as const },
  { href: "/dashboard/rooms", labelKey: "nav.rooms" as const },
  { href: "/dashboard/reservations", labelKey: "nav.reservations" as const },
  { href: "/dashboard/billing", labelKey: "nav.billing" as const },
  { href: "/dashboard/housekeeping", labelKey: "nav.housekeeping" as const },
  { href: "/dashboard/maintenance", labelKey: "nav.maintenance" as const },
  { href: "/dashboard/reports", labelKey: "nav.reports" as const },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }): JSX.Element | null {
  const { user, isLoading, logout } = useAuth();
  const { t, locale, setLocale } = useLocale();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace("/login");
    }
  }, [isLoading, user, router]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500 text-sm">
        {t("common.loading")}
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-screen flex">
      <aside className="w-60 shrink-0 bg-slate-900 text-slate-200 flex flex-col">
        <div className="px-5 py-5 text-white font-semibold text-sm border-b border-slate-800">
          {t("app.title")}
        </div>
        <nav className="flex-1 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`block px-5 py-2 text-sm font-medium ${
                  isActive
                    ? "bg-slate-800 text-white border-l-2 border-brand-500"
                    : "text-slate-400 hover:text-white hover:bg-slate-800/60"
                }`}
              >
                {t(item.labelKey)}
              </Link>
            );
          })}
        </nav>
        <div className="px-5 py-4 border-t border-slate-800 text-xs text-slate-400">
          <div className="mb-2">
            {user.firstName} {user.lastName}
            <div className="text-slate-500">{user.roleName}</div>
          </div>
          <div className="mb-2">
            <NotificationsBell />
          </div>
          <button
            type="button"
            onClick={() => setLocale(locale === "fr" ? "en" : "fr")}
            className="mr-3 hover:text-white"
          >
            {locale === "fr" ? "EN" : "FR"}
          </button>
          <button type="button" onClick={() => logout().then(() => router.push("/login"))} className="hover:text-white">
            {t("nav.logout")}
          </button>
        </div>
      </aside>
      <main className="flex-1 bg-slate-50 p-8">{children}</main>
    </div>
  );
}
