"use client";

import { useEffect, useState } from "react";
import { apiClient, ApiError } from "@/lib/api-client";
import { useLocale } from "@/i18n/locale-context";

interface Hotel {
  id: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  isActive: boolean;
}

export default function HotelsPage(): JSX.Element {
  const { t } = useLocale();
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiClient
      .get<Hotel[]>("/hotels")
      .then(setHotels)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Erreur de chargement"))
      .finally(() => setIsLoading(false));
  }, []);

  return (
    <div>
      <h1 className="text-lg font-semibold text-slate-900 mb-4">{t("hotels.title")}</h1>

      {isLoading ? <p className="text-sm text-slate-500">{t("common.loading")}</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {!isLoading && !error ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Nom</th>
                <th className="text-left px-4 py-3 font-medium">Ville</th>
                <th className="text-left px-4 py-3 font-medium">Telephone</th>
                <th className="text-left px-4 py-3 font-medium">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {hotels.map((hotel) => (
                <tr key={hotel.id}>
                  <td className="px-4 py-3 font-medium text-slate-800">{hotel.name}</td>
                  <td className="px-4 py-3 text-slate-600">{hotel.city}</td>
                  <td className="px-4 py-3 text-slate-600">{hotel.phone}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                        hotel.isActive
                          ? "bg-emerald-100 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {hotel.isActive ? "Actif" : "Inactif"}
                    </span>
                  </td>
                </tr>
              ))}
              {hotels.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                    Aucun etablissement
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
