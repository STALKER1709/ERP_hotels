"use client";

/**
 * File d'attente de mutations creees hors-ligne, persistee en IndexedDB.
 * Volontairement minimale (pas de librairie externe) : un seul object store,
 * cle auto-incrementee, lecture/ecriture sequentielle. Suffisant pour le
 * volume d'ecritures d'un poste de reception (quelques mutations en attente
 * au plus, jamais des milliers).
 */

const DB_NAME = "erp-hotels-offline";
const DB_VERSION = 1;
const STORE_NAME = "pending-mutations";

export interface QueuedMutation {
  id: number;
  path: string;
  body: unknown;
  createdAt: string;
  label: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id", autoIncrement: true });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function enqueueMutation(
  path: string,
  body: unknown,
  label: string,
): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).add({
      path,
      body,
      label,
      createdAt: new Date().toISOString(),
    });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listQueuedMutations(): Promise<QueuedMutation[]> {
  const db = await openDb();
  const result = await new Promise<QueuedMutation[]>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result as QueuedMutation[]);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return result;
}

export async function removeQueuedMutation(id: number): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
