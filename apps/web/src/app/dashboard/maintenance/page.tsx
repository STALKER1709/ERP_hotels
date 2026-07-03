"use client";

import { useEffect, useState, type FormEvent } from "react";
import { MAINTENANCE_STATUS } from "@erp-hotels/shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useCurrentHotel } from "@/lib/hotel-context";
import { useLocale } from "@/i18n/locale-context";

interface Room {
  id: string;
  number: string;
}

interface MaintenanceTicket {
  id: string;
  title: string;
  description: string;
  priority: string;
  status: string;
  room: { number: string } | null;
}

const NEXT_STATUS: Record<string, string | null> = {
  [MAINTENANCE_STATUS.OPEN]: MAINTENANCE_STATUS.IN_PROGRESS,
  [MAINTENANCE_STATUS.IN_PROGRESS]: MAINTENANCE_STATUS.RESOLVED,
  [MAINTENANCE_STATUS.RESOLVED]: MAINTENANCE_STATUS.CLOSED,
  [MAINTENANCE_STATUS.CLOSED]: null,
};

const STATUS_STYLES: Record<string, string> = {
  [MAINTENANCE_STATUS.OPEN]: "bg-red-100 text-red-700",
  [MAINTENANCE_STATUS.IN_PROGRESS]: "bg-blue-100 text-blue-700",
  [MAINTENANCE_STATUS.RESOLVED]: "bg-emerald-100 text-emerald-700",
  [MAINTENANCE_STATUS.CLOSED]: "bg-slate-100 text-slate-500",
};

const emptyForm = { roomId: "", title: "", description: "", priority: "MEDIUM" };

export default function MaintenancePage(): JSX.Element {
  const { t } = useLocale();
  const { currentHotelId } = useCurrentHotel();
  const [tickets, setTickets] = useState<MaintenanceTicket[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);

  function load(hotelId: string): void {
    setIsLoading(true);
    Promise.all([
      apiClient.get<MaintenanceTicket[]>(`/hotels/${hotelId}/maintenance-tickets`),
      apiClient.get<Room[]>(`/hotels/${hotelId}/rooms`),
    ])
      .then(([ticketsData, roomsData]) => {
        setTickets(ticketsData);
        setRooms(roomsData);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Erreur de chargement"))
      .finally(() => setIsLoading(false));
  }

  useEffect(() => {
    if (currentHotelId) load(currentHotelId);
  }, [currentHotelId]);

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!currentHotelId) return;
    try {
      await apiClient.post(`/hotels/${currentHotelId}/maintenance-tickets`, {
        roomId: form.roomId || undefined,
        title: form.title,
        description: form.description,
        priority: form.priority,
      });
      setShowForm(false);
      setForm(emptyForm);
      load(currentHotelId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur");
    }
  }

  async function advance(ticketId: string, nextStatus: string): Promise<void> {
    if (!currentHotelId) return;
    try {
      await apiClient.patch(`/hotels/${currentHotelId}/maintenance-tickets/${ticketId}/status`, {
        status: nextStatus,
      });
      load(currentHotelId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur");
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold text-slate-900">{t("maintenance.title")}</h1>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="rounded-lg bg-brand-600 text-white text-sm font-medium px-4 py-2 hover:bg-brand-700"
        >
          {t("maintenance.newTicket")}
        </button>
      </div>

      {showForm ? (
        <form onSubmit={handleCreate} className="bg-white rounded-xl border border-slate-200 p-5 mb-5 grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{t("rooms.number")}</label>
            <select
              value={form.roomId}
              onChange={(e) => setForm((f) => ({ ...f, roomId: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">--</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.number}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">{t("maintenance.priority")}</label>
            <select
              value={form.priority}
              onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="URGENT">URGENT</option>
            </select>
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-slate-500 mb-1">Titre</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="col-span-2">
            <label className="block text-xs font-medium text-slate-500 mb-1">Description</label>
            <textarea
              required
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              rows={3}
            />
          </div>
          <div className="col-span-2 flex gap-3">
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
                <th className="text-left px-4 py-3 font-medium">Titre</th>
                <th className="text-left px-4 py-3 font-medium">{t("rooms.number")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("maintenance.priority")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("rooms.status")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("reservations.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tickets.map((ticket) => {
                const next = NEXT_STATUS[ticket.status];
                return (
                  <tr key={ticket.id}>
                    <td className="px-4 py-3 font-medium text-slate-800">{ticket.title}</td>
                    <td className="px-4 py-3 text-slate-600">{ticket.room?.number ?? "-"}</td>
                    <td className="px-4 py-3 text-slate-600">{ticket.priority}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                          STATUS_STYLES[ticket.status] ?? "bg-slate-100 text-slate-500"
                        }`}
                      >
                        {ticket.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {next ? (
                        <button onClick={() => advance(ticket.id, next)} className="text-brand-600 hover:underline">
                          -&gt; {next}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              })}
              {tickets.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    Aucun ticket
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
