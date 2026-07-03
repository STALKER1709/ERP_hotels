"use client";

import { useEffect, useState, type FormEvent } from "react";
import { RESERVATION_STATUS } from "@erp-hotels/shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useCurrentHotel } from "@/lib/hotel-context";
import { useLocale } from "@/i18n/locale-context";

interface Room {
  id: string;
  number: string;
}

interface Reservation {
  id: string;
  status: string;
  checkInDate: string;
  checkOutDate: string;
  room: { number: string };
  guest: { firstName: string; lastName: string };
}

const STATUS_STYLES: Record<string, string> = {
  [RESERVATION_STATUS.PENDING]: "bg-slate-100 text-slate-600",
  [RESERVATION_STATUS.CONFIRMED]: "bg-blue-100 text-blue-700",
  [RESERVATION_STATUS.CHECKED_IN]: "bg-emerald-100 text-emerald-700",
  [RESERVATION_STATUS.CHECKED_OUT]: "bg-slate-200 text-slate-600",
  [RESERVATION_STATUS.CANCELLED]: "bg-red-100 text-red-700",
  [RESERVATION_STATUS.NO_SHOW]: "bg-amber-100 text-amber-700",
};

const emptyForm = {
  roomId: "",
  firstName: "",
  lastName: "",
  phone: "",
  checkInDate: "",
  checkOutDate: "",
};

export default function ReservationsPage(): JSX.Element {
  const { t } = useLocale();
  const { currentHotelId } = useCurrentHotel();
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [queuedMessage, setQueuedMessage] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  function loadData(hotelId: string): void {
    setIsLoading(true);
    Promise.all([
      apiClient.get<Reservation[]>(`/hotels/${hotelId}/reservations`),
      apiClient.get<Room[]>(`/hotels/${hotelId}/rooms`),
    ])
      .then(([reservationsData, roomsData]) => {
        setReservations(reservationsData);
        setRooms(roomsData);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : "Erreur de chargement"))
      .finally(() => setIsLoading(false));
  }

  useEffect(() => {
    if (currentHotelId) {
      loadData(currentHotelId);
    }
  }, [currentHotelId]);

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!currentHotelId) return;
    setFormError(null);
    setQueuedMessage(null);
    try {
      const result = await apiClient.postQueueable(
        `/hotels/${currentHotelId}/reservations`,
        {
          hotelId: currentHotelId,
          roomId: form.roomId,
          guest: { firstName: form.firstName, lastName: form.lastName, phone: form.phone || undefined },
          checkInDate: form.checkInDate,
          checkOutDate: form.checkOutDate,
          adults: 1,
          children: 0,
        },
        `Reservation ${form.firstName} ${form.lastName}`,
      );
      setShowForm(false);
      setForm(emptyForm);
      if (result.queued) {
        setQueuedMessage(
          "Pas de connexion : la reservation a ete enregistree localement et sera synchronisee automatiquement au retour du reseau.",
        );
      } else {
        loadData(currentHotelId);
      }
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Erreur lors de la creation");
    }
  }

  async function handleAction(reservationId: string, action: "check-in" | "check-out" | "cancel"): Promise<void> {
    if (!currentHotelId) return;
    try {
      await apiClient.post(`/hotels/${currentHotelId}/reservations/${reservationId}/${action}`);
      loadData(currentHotelId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur lors de l'action");
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-lg font-semibold text-slate-900">{t("reservations.title")}</h1>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="rounded-lg bg-brand-600 text-white text-sm font-medium px-4 py-2 hover:bg-brand-700"
        >
          {t("reservations.new")}
        </button>
      </div>

      {queuedMessage ? (
        <p className="mb-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-sm px-4 py-3">
          {queuedMessage}
        </p>
      ) : null}

      {showForm ? (
        <form
          onSubmit={handleCreate}
          className="bg-white rounded-xl border border-slate-200 p-5 mb-5 grid grid-cols-2 sm:grid-cols-3 gap-4"
        >
          <div>
            <label htmlFor="res-room" className="block text-xs font-medium text-slate-500 mb-1">
              {t("reservations.room")}
            </label>
            <select
              id="res-room"
              required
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
            <label htmlFor="res-first-name" className="block text-xs font-medium text-slate-500 mb-1">
              Prenom
            </label>
            <input
              id="res-first-name"
              required
              value={form.firstName}
              onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="res-last-name" className="block text-xs font-medium text-slate-500 mb-1">
              Nom
            </label>
            <input
              id="res-last-name"
              required
              value={form.lastName}
              onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="res-phone" className="block text-xs font-medium text-slate-500 mb-1">
              Telephone
            </label>
            <input
              id="res-phone"
              value={form.phone}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="res-checkin" className="block text-xs font-medium text-slate-500 mb-1">
              {t("reservations.checkin")}
            </label>
            <input
              id="res-checkin"
              type="date"
              required
              value={form.checkInDate}
              onChange={(e) => setForm((f) => ({ ...f, checkInDate: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="res-checkout" className="block text-xs font-medium text-slate-500 mb-1">
              {t("reservations.checkout")}
            </label>
            <input
              id="res-checkout"
              type="date"
              required
              value={form.checkOutDate}
              onChange={(e) => setForm((f) => ({ ...f, checkOutDate: e.target.value }))}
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
                <th className="text-left px-4 py-3 font-medium">{t("reservations.guest")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("reservations.room")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("reservations.checkin")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("reservations.checkout")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("reservations.status")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("reservations.actions")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reservations.map((reservation) => (
                <tr key={reservation.id}>
                  <td className="px-4 py-3 font-medium text-slate-800">
                    {reservation.guest.firstName} {reservation.guest.lastName}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{reservation.room.number}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {new Date(reservation.checkInDate).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {new Date(reservation.checkOutDate).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                        STATUS_STYLES[reservation.status] ?? "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {reservation.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 space-x-3 text-xs">
                    {reservation.status === RESERVATION_STATUS.CONFIRMED ? (
                      <button
                        onClick={() => handleAction(reservation.id, "check-in")}
                        className="text-brand-600 hover:underline"
                      >
                        {t("reservations.doCheckin")}
                      </button>
                    ) : null}
                    {reservation.status === RESERVATION_STATUS.CHECKED_IN ? (
                      <button
                        onClick={() => handleAction(reservation.id, "check-out")}
                        className="text-brand-600 hover:underline"
                      >
                        {t("reservations.doCheckout")}
                      </button>
                    ) : null}
                    {reservation.status === RESERVATION_STATUS.PENDING ||
                    reservation.status === RESERVATION_STATUS.CONFIRMED ? (
                      <button
                        onClick={() => handleAction(reservation.id, "cancel")}
                        className="text-red-600 hover:underline"
                      >
                        {t("reservations.cancel")}
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
              {reservations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-slate-400">
                    Aucune reservation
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
