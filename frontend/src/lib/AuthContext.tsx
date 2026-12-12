import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { apiFetch, getInMemoryAccessToken, setInMemoryAccessToken } from "./api";
import type { AuthTokenResponse, UserPublic } from "./types";

interface AuthContextValue {
  user: UserPublic | null;
  accessToken: string | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<UserPublic>;
  loginWithGoogle: (credential: string) => Promise<UserPublic>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const queryClient = useQueryClient();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<AuthTokenResponse>("/auth/refresh", {
          method: "POST",
          skipAuthRefresh: true,
        });
        if (!active) return;
        setInMemoryAccessToken(res.access_token);
        setAccessToken(res.access_token);
        setUser(res.user);
      } catch {
        if (!active) return;
        setInMemoryAccessToken(null);
        setAccessToken(null);
        setUser(null);
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<UserPublic> => {
    const res = await apiFetch<AuthTokenResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
      skipAuthRefresh: true,
    });
    setInMemoryAccessToken(res.access_token);
    setAccessToken(res.access_token);
    setUser(res.user);
    return res.user;
  }, []);

  const loginWithGoogle = useCallback(async (credential: string): Promise<UserPublic> => {
    const res = await apiFetch<AuthTokenResponse>("/auth/google", {
      method: "POST",
      body: JSON.stringify({ credential }),
      skipAuthRefresh: true,
    });
    setInMemoryAccessToken(res.access_token);
    setAccessToken(res.access_token);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch("/auth/logout", { method: "POST", skipAuthRefresh: true });
    } catch {
    }
    setInMemoryAccessToken(null);
    setAccessToken(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const refreshUser = useCallback(async () => {
    if (!getInMemoryAccessToken()) return;
    const me = await apiFetch<UserPublic>("/users/me");
    setUser(me);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, accessToken, isLoading, login, loginWithGoogle, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
