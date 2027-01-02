import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api, errMsg } from "../api";
import { clearRuntimeCaches } from "../lib/pwaCache";
import { safeLocal } from "../lib/safeStorage";
import { clearOfflineStore } from "../lib/offlineStore";

const AuthContext = createContext(null);
const LAST_USER_KEY = "edumind-last-user";

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore session from httpOnly cookie on load.
  useEffect(() => {
    api
      .get("/api/auth/me")
      .then(({ data }) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const clearUserCaches = () => Promise.allSettled([clearRuntimeCaches(), clearOfflineStore()]);

  const persist = async (data) => {
    const prevUserId = safeLocal.get(LAST_USER_KEY);
    const nextUserId = String(data.user?._id || "");
    if (prevUserId && nextUserId && prevUserId !== nextUserId) {
      await clearUserCaches();
    }
    if (nextUserId) safeLocal.set(LAST_USER_KEY, nextUserId);
    setUser(data.user);
    return data.user;
  };

  const login = useCallback(async (email, password) => {
    const { data } = await api.post("/api/auth/login", { email, password });
    return persist(data);
  }, []);

  const loginDemo = useCallback(async () => {
    const { data } = await api.post("/api/auth/demo");
    return persist(data);
  }, []);

  const register = useCallback(async (payload) => {
    const { data } = await api.post("/api/auth/register", payload);
    return persist(data);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/api/auth/logout");
    } catch { /* ignore network errors on sign out */ }
    safeLocal.remove(LAST_USER_KEY);
    await clearUserCaches();
    setUser(null);
  }, []);

  const logoutAll = useCallback(async () => {
    await api.post("/api/auth/logout-all");
    safeLocal.remove(LAST_USER_KEY);
    await clearUserCaches();
    setUser(null);
  }, []);

  const updateProfile = useCallback(async (patch) => {
    const { data } = await api.put("/api/auth/me", patch);
    setUser(data.user);
    return data.user;
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        loginDemo,
        register,
        logout,
        logoutAll,
        updateProfile,
        setUser,
        errMsg,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
