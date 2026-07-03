"use client";

import { useEffect, useState } from "react";
import { apiClient } from "@/lib/api-client";
import { useLocale } from "@/i18n/locale-context";

interface Notification {
  id: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export function NotificationsBell(): JSX.Element {
  const { t } = useLocale();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [isOpen, setIsOpen] = useState(false);

  function load(): void {
    apiClient.get<Notification[]>("/notifications").then(setNotifications).catch(() => undefined);
  }

  useEffect(() => {
    load();
  }, []);

  async function markRead(id: string): Promise<void> {
    await apiClient.patch(`/notifications/${id}/read`).catch(() => undefined);
    load();
  }

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="relative text-slate-400 hover:text-white text-xs font-medium"
      >
        {t("notifications.title")}
        {unreadCount > 0 ? (
          <span className="absolute -top-2 -right-3 bg-red-500 text-white text-[10px] rounded-full w-4 h-4 flex items-center justify-center">
            {unreadCount}
          </span>
        ) : null}
      </button>

      {isOpen ? (
        <div className="absolute bottom-full left-0 mb-2 w-72 bg-white border border-slate-200 rounded-lg shadow-lg max-h-80 overflow-y-auto z-10">
          {notifications.length === 0 ? (
            <p className="p-3 text-xs text-slate-400">{t("notifications.empty")}</p>
          ) : (
            notifications.map((notification) => (
              <div
                key={notification.id}
                className={`p-3 border-b border-slate-100 text-xs ${notification.readAt ? "text-slate-400" : "text-slate-800"}`}
              >
                <div className="font-medium">{notification.title}</div>
                <div className="mt-0.5">{notification.body}</div>
                {!notification.readAt ? (
                  <button onClick={() => markRead(notification.id)} className="mt-1 text-brand-600 hover:underline">
                    {t("notifications.markRead")}
                  </button>
                ) : null}
              </div>
            ))
          )}
        </div>
      ) : null}
    </div>
  );
}
