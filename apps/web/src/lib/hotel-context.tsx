"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { apiClient } from "./api-client";
import { useAuth } from "./auth-context";

export interface Hotel {
  id: string;
  name: string;
  city: string;
}

interface HotelContextValue {
  hotels: Hotel[];
  currentHotelId: string | null;
  setCurrentHotelId: (hotelId: string) => void;
  isLoading: boolean;
}

const HotelContext = createContext<HotelContextValue | undefined>(undefined);

/**
 * Resout l'etablissement courant : un utilisateur rattache a un seul hotel
 * (reception, caisse, etc.) l'utilise directement ; un administrateur
 * multi-site choisit parmi les etablissements de son organisation.
 */
export function HotelProvider({ children }: { children: ReactNode }): JSX.Element {
  const { user } = useAuth();
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [currentHotelId, setCurrentHotelId] = useState<string | null>(user?.hotelId ?? null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setIsLoading(false);
      return;
    }

    if (user.hotelId) {
      setCurrentHotelId(user.hotelId);
      setIsLoading(false);
      return;
    }

    apiClient
      .get<Hotel[]>("/hotels")
      .then((data) => {
        setHotels(data);
        setCurrentHotelId((prev) => prev ?? data[0]?.id ?? null);
      })
      .finally(() => setIsLoading(false));
  }, [user]);

  const value = useMemo<HotelContextValue>(
    () => ({ hotels, currentHotelId, setCurrentHotelId, isLoading }),
    [hotels, currentHotelId, isLoading],
  );

  return <HotelContext.Provider value={value}>{children}</HotelContext.Provider>;
}

export function useCurrentHotel(): HotelContextValue {
  const context = useContext(HotelContext);
  if (!context) {
    throw new Error("useCurrentHotel doit etre utilise a l'interieur de HotelProvider");
  }
  return context;
}
