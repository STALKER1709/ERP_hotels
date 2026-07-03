"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ROOM_STATUS } from "@erp-hotels/shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useCurrentHotel } from "@/lib/hotel-context";
import { useLocale } from "@/i18n/locale-context";

interface Room {
  id: string;
  number: string;
  type: string;
  capacity: number;
  baseRate: string;
  status: string;
}

const STATUS_STYLES: Record<string, string> = {
  [ROOM_STATUS.AVAILABLE]: "bg-emerald-100 text-emerald-700",
  [ROOM_STATUS.OCCUPIED]: "bg-blue-100 text-blue-700",
  [ROOM_STATUS.DIRTY]: "bg-amber-100 text-amber-700",
  [ROOM_STATUS.CLEANING]: "bg-purple-100 text-purple-700",
  [ROOM_STATUS.OUT_OF_SERVICE]: "bg-red-100 text-red-700",
};

export default function RoomsPage(): JSX.Element {
  const { t } = useLocale();
  const { currentHotelId } = useCurrentHotel();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({ number: "", type: "Standard", capacity: 2, baseRate: 15000 });

  function loadRooms(hotelId: string): void {
    setIsLoading(true);
    apiClient
      .get<Room[]>(`/hotels/${hotelId}/rooms`)
      .then(setRooms)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Erreur de chargement"))
      .finally(() => setIsLoading(false));
  }

  useEffect(() => {
    if (currentHotelId) {
      loadRooms(currentHotelId);
    }
  }, [currentHotelId]);

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!currentHotelId) return;
    setFormError(null);
    try {
      await apiClient.post(`/hotels/${currentHotelId}/rooms`, {
        hotelId: currentHotelId,
        number: form.number,
        type: form.type,
        capacity: Number(form.capacity),
        baseRate: Number(form.baseRate),
      });
      setShowForm(false);
      setForm({ number: "", type: "Standard", capacity: 2, baseRate: 15000 });
      loadRooms(currentHotelId);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Erreur lors de la creation");
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold text-slate-900">{t("rooms.title")}</h1>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="rounded-lg bg-brand-600 text-white text-sm font-medium px-4 py-2 hover:bg-brand-700"
        >
          {t("rooms.add")}
        </button>
      </div>

      {showForm ? (
        <form
          onSubmit={handleCreate}
          className="bg-white rounded-xl border border-slate-200 p-5 mb-5 grid grid-cols-2 sm:grid-cols-4 gap-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{t("rooms.number")}</label>
            <input
              required
              value={form.number}
              onChange={(e) => setForm((f) => ({ ...f, number: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{t("rooms.type")}</label>
            <input
              required
              value={form.type}
              onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{t("rooms.capacity")}</label>
            <input
              type="number"
              min={1}
              required
              value={form.capacity}
              onChange={(e) => setForm((f) => ({ ...f, capacity: Number(e.target.value) }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{t("rooms.rate")}</label>
            <input
              type="number"
              min={0}
              required
              value={form.baseRate}
              onChange={(e) => setForm((f) => ({ ...f, baseRate: Number(e.target.value) }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          {formError ? <p className="col-span-full text-sm text-red-600">{formError}</p> : null}
          <div className="col-span-full flex gap-3">
            <button type="submit" className="rounded-lg bg-brand-600 text-white text-sm font-medium px-4 py-2 hover:bg-brand-700">
              {t("common.save")}
            </button>
            <button type="button" onClick={() => setShowForm(false)} className="text-sm text-slate-500">
              {t("common.cancel")}
            </button>
          </div>
        </form>
      ) : null}

      {isLoading ? <p className="text-sm text-slate-500">{t("common.loading")}</p> : null}
      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {!isLoading && !error ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3 font-medium">{t("rooms.number")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("rooms.type")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("rooms.capacity")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("rooms.rate")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("rooms.status")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rooms.map((room) => (
                <tr key={room.id}>
                  <td className="px-4 py-3 font-medium text-slate-800">{room.number}</td>
                  <td className="px-4 py-3 text-slate-600">{room.type}</td>
                  <td className="px-4 py-3 text-slate-600">{room.capacity}</td>
                  <td className="px-4 py-3 text-slate-600">{room.baseRate}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                        STATUS_STYLES[room.status] ?? "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {room.status}
                    </span>
                  </td>
                </tr>
              ))}
              {rooms.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    Aucune chambre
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
