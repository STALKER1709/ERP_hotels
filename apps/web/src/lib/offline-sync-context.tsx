"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { apiClient, ApiError } from "./api-client";
import { listQueuedMutations, removeQueuedMutation } from "./offline-queue";

interface OfflineSyncContextValue {
  pendingCount: number;
  isSyncing: boolean;
  syncNow: () => Promise<void>;
}

const OfflineSyncContext = createContext<OfflineSyncContextValue | undefined>(undefined);

export function OfflineSyncProvider({ children }: { children: ReactNode }): JSX.Element {
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);

  const refreshCount = useCallback(async () => {
    const queued = await listQueuedMutations();
    setPendingCount(queued.length);
  }, []);

  const syncNow = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return;
    }
    setIsSyncing(true);
    try {
      const queued = await listQueuedMutations();
      // Rejeu dans l'ordre de creation pour preserver la chronologie des
      // reservations saisies hors-ligne.
      for (const mutation of queued.sort((a, b) => a.id - b.id)) {
        try {
          await apiClient.post(mutation.path, mutation.body);
          await removeQueuedMutation(mutation.id);
        } catch (error) {
          if (error instanceof ApiError) {
            // Rejet metier (ex: chevauchement entre-temps) : on retire la
            // mutation plutot que de la retenter indefiniment avec le meme
            // resultat.
            await removeQueuedMutation(mutation.id);
          }
          // Erreur reseau : on la laisse en file pour la prochaine tentative.
        }
      }
    } finally {
      await refreshCount();
      setIsSyncing(false);
    }
  }, [refreshCount]);

  useEffect(() => {
    refreshCount();
    const handleOnline = () => {
      syncNow();
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [refreshCount, syncNow]);

  const value = useMemo<OfflineSyncContextValue>(
    () => ({ pendingCount, isSyncing, syncNow }),
    [pendingCount, isSyncing, syncNow],
  );

  return <OfflineSyncContext.Provider value={value}>{children}</OfflineSyncContext.Provider>;
}

export function useOfflineSync(): OfflineSyncContextValue {
  const context = useContext(OfflineSyncContext);
  if (!context) {
    throw new Error("useOfflineSync doit etre utilise a l'interieur de OfflineSyncProvider");
  }
  return context;
}
