"use client";

import { useEffect, useState } from "react";
import { apiClient, ApiError } from "@/lib/api-client";
import { useCurrentHotel } from "@/lib/hotel-context";
import { useLocale } from "@/i18n/locale-context";

interface DailyReport {
  occupancy: { date: string; totalRooms: number; occupiedRooms: number; occupancyRate: number };
  revenueByCategory: { category: string; total: number }[];
  collections: { method: string; total: number }[];
}

export default function ReportsPage(): JSX.Element {
  const { t } = useLocale();
  const { currentHotelId } = useCurrentHotel();
  const [report, setReport] = useState<DailyReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    if (!currentHotelId) return;
    apiClient
      .get<DailyReport>(`/hotels/${currentHotelId}/reports/daily?date=${date}`)
      .then(setReport)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Erreur de chargement"));
  }, [currentHotelId, date]);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold text-slate-900">{t("reports.title")}</h1>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {report ? (
        <div className="grid grid-cols-3 gap-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h2 className="text-sm font-semibold text-slate-700 mb-3">{t("reports.occupancy")}</h2>
            <div className="text-3xl font-semibold text-brand-600">
              {Math.round(report.occupancy.occupancyRate * 100)}%
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {report.occupancy.occupiedRooms} / {report.occupancy.totalRooms} chambres
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h2 className="text-sm font-semibold text-slate-700 mb-3">{t("reports.revenue")}</h2>
            <ul className="space-y-1 text-sm">
              {report.revenueByCategory.map((row) => (
                <li key={row.category} className="flex justify-between">
                  <span className="text-slate-600">{row.category}</span>
                  <span className="font-medium">{row.total} XAF</span>
                </li>
              ))}
              {report.revenueByCategory.length === 0 ? (
                <li className="text-slate-400">Aucune donnee</li>
              ) : null}
            </ul>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <h2 className="text-sm font-semibold text-slate-700 mb-3">{t("reports.collections")}</h2>
            <ul className="space-y-1 text-sm">
              {report.collections.map((row) => (
                <li key={row.method} className="flex justify-between">
                  <span className="text-slate-600">{row.method}</span>
                  <span className="font-medium">{row.total} XAF</span>
                </li>
              ))}
              {report.collections.length === 0 ? (
                <li className="text-slate-400">Aucune donnee</li>
              ) : null}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}
