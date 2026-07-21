import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { ApiClientError, apiPost } from "../services/api-client.js";

type AuthUser = {
  id: string;
  email: string;
  name: string;
  status: string;
};

type AuthContextValue = {
  accessToken: string | null;
  user: AuthUser | null;
  isReady: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshAccessToken: () => Promise<string | null>;
};

type LoginResponse = { accessToken: string; user: AuthUser };
type RefreshResponse = { accessToken: string; expiresAt: string };

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredUser(): AuthUser | null {
  const stored = window.localStorage.getItem("tor_user");
  if (!stored) return null;
  try {
    return JSON.parse(stored) as AuthUser;
  } catch {
    window.localStorage.removeItem("tor_user");
    window.localStorage.removeItem("tor_access_token");
    return null;
  }
}

function isAccessTokenExpired(token: string): boolean {
  const [, payload] = token.split(".");

  if (!payload) {
    return true;
  }

  try {
    const normalizedPayload = payload.replace(/-/g, "+").replace(/_/g, "/");
    const paddedPayload = normalizedPayload.padEnd(
      normalizedPayload.length + ((4 - (normalizedPayload.length % 4)) % 4),
      "=",
    );
    const parsed = JSON.parse(window.atob(paddedPayload)) as {
      exp?: number;
    };

    if (!parsed.exp) {
      return false;
    }

    return parsed.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [accessToken, setAccessToken] = useState<string | null>(() =>
    window.localStorage.getItem("tor_access_token"),
  );
  const [user, setUser] = useState<AuthUser | null>(() => readStoredUser());
  const [isReady, setIsReady] = useState(false);

  const clearAuth = useCallback(() => {
    setAccessToken(null);
    setUser(null);
    window.localStorage.removeItem("tor_access_token");
    window.localStorage.removeItem("tor_user");
  }, []);

  const refreshAccessToken = useCallback(async () => {
    try {
      const result = await apiPost<RefreshResponse>("/api/auth/refresh");
      setAccessToken(result.accessToken);
      window.localStorage.setItem("tor_access_token", result.accessToken);
      return result.accessToken;
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        clearAuth();
        return null;
      }

      throw error;
    }
  }, [clearAuth]);

  useEffect(() => {
    let cancelled = false;

    async function bootstrapSession() {
      if (!accessToken) {
        setIsReady(true);
        return;
      }

      try {
        if (isAccessTokenExpired(accessToken)) {
          await refreshAccessToken();
        }
      } catch {
        clearAuth();
      } finally {
        if (!cancelled) {
          setIsReady(true);
        }
      }
    }

    void bootstrapSession();

    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      accessToken,
      user,
      isReady,
      isAuthenticated: Boolean(accessToken),
      async login(email, password) {
        const result = await apiPost<LoginResponse>("/api/auth/login", {
          email,
          password,
        });
        setAccessToken(result.accessToken);
        setUser(result.user);
        setIsReady(true);
        window.localStorage.setItem("tor_access_token", result.accessToken);
        window.localStorage.setItem("tor_user", JSON.stringify(result.user));
      },
      async logout() {
        if (accessToken) {
          try {
            await apiPost("/api/auth/logout", undefined, accessToken);
          } catch (error) {
            if (!(error instanceof ApiClientError && error.status === 401)) {
              throw error;
            }
          }
        }
        clearAuth();
      },
      refreshAccessToken,
    }),
    [accessToken, clearAuth, isReady, refreshAccessToken, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }

  return context;
}
