"use client";

import { useEffect, useState } from "react";
import { HOUSEKEEPING_STATUS } from "@erp-hotels/shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useCurrentHotel } from "@/lib/hotel-context";
import { useLocale } from "@/i18n/locale-context";

interface HousekeepingTask {
  id: string;
  type: string;
  status: string;
  notes: string | null;
  room: { number: string };
}

const NEXT_STATUS: Record<string, string | null> = {
  [HOUSEKEEPING_STATUS.PENDING]: HOUSEKEEPING_STATUS.IN_PROGRESS,
  [HOUSEKEEPING_STATUS.IN_PROGRESS]: HOUSEKEEPING_STATUS.DONE,
  [HOUSEKEEPING_STATUS.DONE]: HOUSEKEEPING_STATUS.VERIFIED,
  [HOUSEKEEPING_STATUS.VERIFIED]: null,
};

const STATUS_STYLES: Record<string, string> = {
  [HOUSEKEEPING_STATUS.PENDING]: "bg-slate-100 text-slate-600",
  [HOUSEKEEPING_STATUS.IN_PROGRESS]: "bg-blue-100 text-blue-700",
  [HOUSEKEEPING_STATUS.DONE]: "bg-emerald-100 text-emerald-700",
  [HOUSEKEEPING_STATUS.VERIFIED]: "bg-purple-100 text-purple-700",
};

export default function HousekeepingPage(): JSX.Element {
  const { t } = useLocale();
  const { currentHotelId } = useCurrentHotel();
  const [tasks, setTasks] = useState<HousekeepingTask[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function load(hotelId: string): void {
    setIsLoading(true);
    apiClient
      .get<HousekeepingTask[]>(`/hotels/${hotelId}/housekeeping-tasks`)
      .then(setTasks)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Erreur de chargement"))
      .finally(() => setIsLoading(false));
  }

  useEffect(() => {
    if (currentHotelId) load(currentHotelId);
  }, [currentHotelId]);

  async function advance(taskId: string, nextStatus: string): Promise<void> {
    if (!currentHotelId) return;
    try {
      await apiClient.patch(`/hotels/${currentHotelId}/housekeeping-tasks/${taskId}/status`, {
        status: nextStatus,
      });
      load(currentHotelId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur");
    }
  }

  return (
    <div>
      <h1 className="text-lg font-semibold text-slate-900 mb-4">{t("housekeeping.title")}</h1>

      {isLoading ? <p className="text-sm text-slate-500">{t("common.loading")}</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {!isLoading && !error ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3 font-medium">{t("rooms.number")}</th>
                <th className="text-left px-4 py-3 font-medium">Type</th>
                <th className="text-left px-4 py-3 font-medium">{t("rooms.status")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("reservations.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tasks.map((task) => {
                const next = NEXT_STATUS[task.status];
                return (
                  <tr key={task.id}>
                    <td className="px-4 py-3 font-medium text-slate-800">{task.room.number}</td>
                    <td className="px-4 py-3 text-slate-600">{task.type}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                          STATUS_STYLES[task.status] ?? "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {task.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {next ? (
                        <button onClick={() => advance(task.id, next)} className="text-brand-600 hover:underline">
                          -&gt; {next}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
              {tasks.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                    Aucune tache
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
