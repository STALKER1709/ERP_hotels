import { enqueueMutation } from "./offline-queue";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  skipAuthRetry?: boolean;
}

/**
 * Client HTTP centralise : joint le token d'acces en memoire, transmet le
 * cookie httpOnly de refresh via credentials:'include', et retente une seule
 * fois apres un rafraichissement automatique en cas de 401.
 */
async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? "GET",
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(inMemoryAccessToken ? { Authorization: `Bearer ${inMemoryAccessToken}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (response.status === 401 && !options.skipAuthRetry) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      return request<T>(path, { ...options, skipAuthRetry: true });
    }
  }

  if (!response.ok) {
    let details: unknown;
    try {
      details = await response.json();
    } catch {
      details = undefined;
    }
    const message =
      (details as { message?: string } | undefined)?.message ?? `Erreur API (${response.status})`;
    throw new ApiError(message, response.status, details);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

async function tryRefresh(): Promise<boolean> {
  try {
    const response = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    if (!response.ok) {
      return false;
    }
    const data = (await response.json()) as { accessToken: string };
    setAccessToken(data.accessToken);
    return true;
  } catch {
    return false;
  }
}

export interface QueueableResult<T> {
  queued: boolean;
  data?: T;
}

/**
 * Variante de POST utilisee pour les mutations critiques (creation de
 * reservation) qui doivent pouvoir etre saisies meme hors-ligne : une panne
 * reseau (pas une erreur metier renvoyee par le serveur) met la mutation en
 * file d'attente locale au lieu de faire echouer l'ecran de saisie. Le rejeu
 * se fait au retour du reseau (voir offline-sync.ts).
 */
async function postQueueable<T>(
  path: string,
  body: unknown,
  label: string,
): Promise<QueueableResult<T>> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    await enqueueMutation(path, body, label);
    return { queued: true };
  }

  try {
    const data = await request<T>(path, { method: "POST", body });
    return { queued: false, data };
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    // Erreur reseau (pas une reponse HTTP du serveur) : on met en file.
    await enqueueMutation(path, body, label);
    return { queued: true };
  }
}

export const apiClient = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
  postQueueable,
};
