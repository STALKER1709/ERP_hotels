"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { apiClient, ApiError, setAccessToken } from "./api-client";

export interface CurrentUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roleName: string;
  organizationId: string;
  hotelId: string | null;
}

interface LoginResponse {
  accessToken: string;
  expiresIn: number;
  user: CurrentUser;
}

interface AuthContextValue {
  user: CurrentUser | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }): JSX.Element {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    // Au chargement de l'app, on tente un rafraichissement silencieux : si un
    // cookie de refresh valide existe encore, la session reprend sans
    // demander de reconnexion. Seul un 401 explicite signifie "non
    // authentifie" : une erreur transitoire (429 rate-limit, reseau) ne doit
    // pas deconnecter un utilisateur dont la session est en realite valide,
    // on retente donc une fois avant d'abandonner.
    async function bootstrap(): Promise<void> {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const data = await apiClient.post<LoginResponse>("/auth/refresh");
          if (!cancelled) {
            setAccessToken(data.accessToken);
            setUser(data.user);
          }
          return;
        } catch (error) {
          const isUnauthorized = error instanceof ApiError && error.status === 401;
          if (isUnauthorized || attempt === 1) {
            if (!cancelled) {
              setAccessToken(null);
              setUser(null);
            }
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, 1500));
        }
      }
    }

    bootstrap().finally(() => {
      if (!cancelled) {
        setIsLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiClient.post<LoginResponse>("/auth/login", { email, password });
    setAccessToken(data.accessToken);
    setUser(data.user);
  }, []);

  const logout = useCallback(async () => {
    await apiClient.post("/auth/logout").catch(() => undefined);
    setAccessToken(null);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, isLoading, login, logout }),
    [user, isLoading, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth doit etre utilise a l'interieur de AuthProvider");
  }
  return context;
}
