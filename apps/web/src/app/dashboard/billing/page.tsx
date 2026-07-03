"use client";

import { useEffect, useState, type FormEvent } from "react";
import { INVOICE_LINE_CATEGORY, PAYMENT_METHOD } from "@erp-hotels/shared";
import type { InvoiceLineCategory, PaymentMethod } from "@erp-hotels/shared";
import { apiClient, ApiError } from "@/lib/api-client";
import { useCurrentHotel } from "@/lib/hotel-context";
import { useLocale } from "@/i18n/locale-context";

interface Invoice {
  id: string;
  status: string;
  totalDue: number;
  totalPaid: number;
  balance: number;
  guest: { firstName: string; lastName: string };
  lines: { id: string; description: string; amount: string }[];
}

interface CashSession {
  id: string;
  status: string;
  openingBalance: string;
}

export default function BillingPage(): JSX.Element {
  const { t } = useLocale();
  const { currentHotelId } = useCurrentHotel();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [cashSession, setCashSession] = useState<CashSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [lineForm, setLineForm] = useState<{ description: string; category: InvoiceLineCategory; unitPrice: number }>({
    description: "",
    category: INVOICE_LINE_CATEGORY.SERVICE,
    unitPrice: 0,
  });
  const [paymentForm, setPaymentForm] = useState<{ amount: number; method: PaymentMethod; reference: string }>({
    amount: 0,
    method: PAYMENT_METHOD.CASH,
    reference: "",
  });
  const [openingBalance, setOpeningBalance] = useState(0);
  const [closingBalance, setClosingBalance] = useState(0);

  function load(hotelId: string): void {
    apiClient
      .get<Invoice[]>(`/hotels/${hotelId}/invoices`)
      .then(setInvoices)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Erreur de chargement"));
    apiClient
      .get<CashSession | null>(`/hotels/${hotelId}/cash-sessions/current`)
      .then(setCashSession)
      .catch(() => setCashSession(null));
  }

  useEffect(() => {
    if (currentHotelId) load(currentHotelId);
  }, [currentHotelId]);

  async function openSession(): Promise<void> {
    if (!currentHotelId) return;
    try {
      await apiClient.post(`/hotels/${currentHotelId}/cash-sessions`, { openingBalance });
      load(currentHotelId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur");
    }
  }

  async function closeSession(): Promise<void> {
    if (!currentHotelId || !cashSession) return;
    try {
      await apiClient.post(`/hotels/${currentHotelId}/cash-sessions/${cashSession.id}/close`, {
        closingBalance,
      });
      load(currentHotelId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur");
    }
  }

  async function addLine(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!currentHotelId || !selectedInvoiceId) return;
    try {
      await apiClient.post(`/hotels/${currentHotelId}/invoices/${selectedInvoiceId}/lines`, {
        description: lineForm.description,
        category: lineForm.category,
        quantity: 1,
        unitPrice: lineForm.unitPrice,
      });
      setLineForm({ description: "", category: INVOICE_LINE_CATEGORY.SERVICE, unitPrice: 0 });
      load(currentHotelId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur");
    }
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!currentHotelId || !selectedInvoiceId) return;
    try {
      await apiClient.post(`/hotels/${currentHotelId}/payments`, {
        invoiceId: selectedInvoiceId,
        amount: paymentForm.amount,
        method: paymentForm.method,
        reference: paymentForm.reference || undefined,
      });
      setPaymentForm({ amount: 0, method: PAYMENT_METHOD.CASH, reference: "" });
      load(currentHotelId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Erreur");
    }
  }

  const selectedInvoice = invoices.find((invoice) => invoice.id === selectedInvoiceId) ?? null;

  return (
    <div>
      <h1 className="text-lg font-semibold text-slate-900 mb-4">{t("nav.billing")}</h1>
      {error ? <p className="text-sm text-red-600 mb-3">{error}</p> : null}

      <div className="bg-white rounded-xl border border-slate-200 p-5 mb-6">
        <h2 className="text-sm font-semibold text-slate-700 mb-3">{t("billing.cashSession")}</h2>
        {cashSession ? (
          <div className="flex items-end gap-3">
            <div>
              <div className="text-xs text-slate-500">Fond initial</div>
              <div className="text-sm font-medium">{cashSession.openingBalance} XAF</div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                {t("billing.closingBalance")}
              </label>
              <input
                type="number"
                value={closingBalance}
                onChange={(e) => setClosingBalance(Number(e.target.value))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm w-40"
              />
            </div>
            <button onClick={closeSession} className="rounded-lg bg-red-600 text-white text-sm font-medium px-4 py-2 hover:bg-red-700">
              {t("billing.closeSession")}
            </button>
          </div>
        ) : (
          <div className="flex items-end gap-3">
            <p className="text-sm text-slate-500">{t("billing.noOpenSession")}</p>
            <div>
              <label className="block text-xs font-medium text-slate-500 mb-1">
                {t("billing.openingBalance")}
              </label>
              <input
                type="number"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(Number(e.target.value))}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm w-40"
              />
            </div>
            <button onClick={openSession} className="rounded-lg bg-brand-600 text-white text-sm font-medium px-4 py-2 hover:bg-brand-700">
              {t("billing.openSession")}
            </button>
          </div>
        )}
      </div>

      <h2 className="text-sm font-semibold text-slate-700 mb-3">{t("billing.invoices")}</h2>
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden mb-6">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
            <tr>
              <th className="text-left px-4 py-3 font-medium">{t("reservations.guest")}</th>
              <th className="text-left px-4 py-3 font-medium">{t("billing.due")}</th>
              <th className="text-left px-4 py-3 font-medium">{t("billing.paid")}</th>
              <th className="text-left px-4 py-3 font-medium">{t("billing.balance")}</th>
              <th className="text-left px-4 py-3 font-medium">{t("rooms.status")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoices.map((invoice) => (
              <tr
                key={invoice.id}
                onClick={() => setSelectedInvoiceId(invoice.id)}
                className={`cursor-pointer ${selectedInvoiceId === invoice.id ? "bg-brand-50" : ""}`}
              >
                <td className="px-4 py-3 font-medium text-slate-800">
                  {invoice.guest.firstName} {invoice.guest.lastName}
                </td>
                <td className="px-4 py-3 text-slate-600">{invoice.totalDue}</td>
                <td className="px-4 py-3 text-slate-600">{invoice.totalPaid}</td>
                <td className="px-4 py-3 font-medium">{invoice.balance}</td>
                <td className="px-4 py-3 text-slate-600">{invoice.status}</td>
              </tr>
            ))}
            {invoices.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                  Aucune facture
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {selectedInvoice ? (
        <div className="grid grid-cols-2 gap-6">
          <form onSubmit={addLine} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-700">{t("billing.addLine")}</h3>
            <input
              required
              placeholder="Description"
              value={lineForm.description}
              onChange={(e) => setLineForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={lineForm.category}
              onChange={(e) => setLineForm((f) => ({ ...f, category: e.target.value as typeof f.category }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value={INVOICE_LINE_CATEGORY.SERVICE}>SERVICE</option>
              <option value={INVOICE_LINE_CATEGORY.TAX}>TAX</option>
              <option value={INVOICE_LINE_CATEGORY.OTHER}>OTHER</option>
            </select>
            <input
              type="number"
              required
              placeholder="Montant (XAF)"
              value={lineForm.unitPrice}
              onChange={(e) => setLineForm((f) => ({ ...f, unitPrice: Number(e.target.value) }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button type="submit" className="rounded-lg bg-brand-600 text-white text-sm font-medium px-4 py-2 hover:bg-brand-700">
              {t("common.save")}
            </button>
          </form>

          <form onSubmit={recordPayment} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-700">{t("billing.recordPayment")}</h3>
            <input
              type="number"
              required
              placeholder="Montant (XAF)"
              value={paymentForm.amount}
              onChange={(e) => setPaymentForm((f) => ({ ...f, amount: Number(e.target.value) }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={paymentForm.method}
              onChange={(e) => setPaymentForm((f) => ({ ...f, method: e.target.value as typeof f.method }))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value={PAYMENT_METHOD.CASH}>CASH</option>
              <option value={PAYMENT_METHOD.CARD}>CARD</option>
              <option value={PAYMENT_METHOD.MOBILE_MONEY}>MOBILE MONEY</option>
              <option value={PAYMENT_METHOD.CREDIT}>CREDIT</option>
            </select>
            {paymentForm.method === PAYMENT_METHOD.MOBILE_MONEY ? (
              <input
                required
                placeholder="Reference transaction"
                value={paymentForm.reference}
                onChange={(e) => setPaymentForm((f) => ({ ...f, reference: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            ) : null}
            <button type="submit" className="rounded-lg bg-brand-600 text-white text-sm font-medium px-4 py-2 hover:bg-brand-700">
              {t("billing.recordPayment")}
            </button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
