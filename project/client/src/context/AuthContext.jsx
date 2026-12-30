import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import api, { getErrorMessage, TOKEN_KEY } from "../api/client.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [preferences, setPreferences] = useState(null);
  const [meta, setMeta] = useState({ googleAuthEnabled: false, llmEnabled: false, emailEnabled: false });
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const applySession = useCallback((data) => {
    setUser(data.user);
    if (data.preferences) setPreferences(data.preferences);
    if (data.meta) setMeta(data.meta);
    if (typeof data.unreadCount === "number") setUnreadCount(data.unreadCount);
  }, []);

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    setPreferences(null);
    setUnreadCount(0);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await api.get("/auth/me");
      applySession(data);
      return data;
    } catch {
      return null;
    }
  }, [applySession]);

  useEffect(() => {
    let active = true;
    api
      .get("/auth/config")
      .then(({ data }) => {
        if (active) setMeta((current) => ({ ...current, ...data }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!localStorage.getItem(TOKEN_KEY)) {
        setLoading(false);
        return;
      }
      try {
        const { data } = await api.get("/auth/me");
        if (active) applySession(data);
      } catch {
        if (active) clearSession();
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [applySession, clearSession]);

  useEffect(() => {
    const onUnauthorized = () => {
      clearSession();
      setLoading(false);
    };
    window.addEventListener("opportrack:unauthorized", onUnauthorized);
    return () => window.removeEventListener("opportrack:unauthorized", onUnauthorized);
  }, [clearSession]);

  const finishAuth = useCallback(
    (data) => {
      localStorage.setItem(TOKEN_KEY, data.token);
      applySession({ ...data, unreadCount: 0 });
      return data.user;
    },
    [applySession]
  );

  const login = useCallback(
    async (email, password) => {
      const { data } = await api.post("/auth/login", { email, password });
      return finishAuth(data);
    },
    [finishAuth]
  );

  const register = useCallback(
    async ({ name, email, password }) => {
      const { data } = await api.post("/auth/register", { name, email, password });
      return finishAuth(data);
    },
    [finishAuth]
  );

  const loginWithGoogle = useCallback(
    async (idToken) => {
      const { data } = await api.post("/auth/google", { idToken });
      return finishAuth(data);
    },
    [finishAuth]
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } catch {
      // Even if the server call fails, clear the local session.
    }
    clearSession();
  }, [clearSession]);

  const updatePreferences = useCallback(async (patch) => {
    const { data } = await api.put("/preferences", patch);
    setPreferences(data.preferences);
    setUser(data.user);
    return data;
  }, []);

  const completeOnboarding = useCallback(async () => {
    const { data } = await api.post("/preferences/complete");
    setUser(data.user);
    setPreferences(data.preferences);
    return data;
  }, []);

  const value = useMemo(
    () => ({
      user,
      preferences,
      meta,
      unreadCount,
      loading,
      isAuthenticated: Boolean(user),
      login,
      register,
      loginWithGoogle,
      logout,
      updatePreferences,
      completeOnboarding,
      refreshUser,
      setUnreadCount,
      setPreferences,
      setUser,
      clearSession,
    }),
    [
      user,
      preferences,
      meta,
      unreadCount,
      loading,
      login,
      register,
      loginWithGoogle,
      logout,
      updatePreferences,
      completeOnboarding,
      refreshUser,
      setUnreadCount,
      clearSession,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

export { getErrorMessage };
