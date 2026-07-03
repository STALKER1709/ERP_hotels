"use client";

import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/i18n/locale-context";

export default function DashboardHomePage(): JSX.Element {
  const { user } = useAuth();
  const { t } = useLocale();

  return (
    <div>
      <h1 className="text-lg font-semibold text-slate-900 mb-2">{t("nav.dashboard")}</h1>
      <p className="text-sm text-slate-500">
        {user?.firstName} {user?.lastName} - {user?.roleName}
      </p>
    </div>
  );
}
