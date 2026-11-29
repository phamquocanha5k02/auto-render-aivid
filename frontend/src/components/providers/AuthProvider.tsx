"use client";

import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  getCurrentUser,
  loginUser,
  registerUser,
  type LoginRequest,
  type RegisterRequest,
  type User,
} from "@/api/auth";
import { onSessionUnauthorized } from "@/api/client";
import { clearAuthSession, getAccessToken, setAuthSession } from "@/lib/auth-storage";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  login: (payload: LoginRequest) => Promise<User>;
  register: (payload: RegisterRequest) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<User | null>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  const router = useRouter();
  const pathname = usePathname();

  const refreshUser = useCallback(async (): Promise<User | null> => {
    const token = getAccessToken();
    if (!token) {
      setUser(null);
      setStatus("unauthenticated");
      return null;
    }

    try {
      const current = await getCurrentUser();
      setUser(current);
      setStatus("authenticated");
      return current;
    } catch {
      clearAuthSession();
      setUser(null);
      setStatus("unauthenticated");
      return null;
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    return onSessionUnauthorized(() => {
      setUser(null);
      setStatus("unauthenticated");
      if (pathname !== "/login" && pathname !== "/register") {
        toast.error("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.", {
          id: "session-expired",
        });
        router.replace("/login");
      }
    });
  }, [pathname, router]);

  const login = useCallback(async (payload: LoginRequest): Promise<User> => {
    const tokenResp = await loginUser(payload);
    setAuthSession(tokenResp);
    const current = await getCurrentUser();
    setUser(current);
    setStatus("authenticated");
    return current;
  }, []);

  const register = useCallback(async (payload: RegisterRequest): Promise<User> => {
    return registerUser(payload);
  }, []);

  const logout = useCallback(() => {
    clearAuthSession();
    setUser(null);
    setStatus("unauthenticated");
    toast("Đã đăng xuất khỏi Studio.");
    router.replace("/login");
  }, [router]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      login,
      register,
      logout,
      refreshUser,
    }),
    [user, status, login, register, logout, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
