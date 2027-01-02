import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api } from "../api";
import { useAuth } from "./AuthContext";
import { safeLocal } from "../lib/safeStorage";

const ModelsContext = createContext(null);
const STORAGE_KEY = "edumind-ai-selection";

function readStorage() {
  try {
    return JSON.parse(safeLocal.get(STORAGE_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

export function ModelsProvider({ children }) {
  const { user } = useAuth();
  const [models, setModels] = useState([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState("");
  const [selection, setSelectionState] = useState(() => readStorage());

  const fetchModels = useCallback(async (forceRefresh = false) => {
    if (!user) return;
    setLoading(true);
    try {
      const { data } = await api.get(`/api/models${forceRefresh ? "?refresh=1" : ""}`);
      const list = data.models || [];
      setModels(list);

      // Detect if any previously selected model was removed from the live catalog (3.3)
      const cur = readStorage();
      let changed = false;
      const checkItem = (item) =>
        item && !list.some((m) => m.provider === item.provider && m.id === item.model);

      if (checkItem(cur.default)) {
        setNotice(`${cur.default.model} is no longer available — switched back to Auto (recommended).`);
        delete cur.default;
        changed = true;
      }
      if (cur.features) {
        for (const [feat, item] of Object.entries(cur.features)) {
          if (checkItem(item)) {
            setNotice(`${item.model} is no longer available — switched ${feat} back to Auto.`);
            delete cur.features[feat];
            changed = true;
          }
        }
      }
      if (changed) {
        safeLocal.set(STORAGE_KEY, JSON.stringify(cur));
        setSelectionState({ ...cur });
      }
    } catch {
      // Keep existing cached list if offline or unauthenticated
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    fetchModels(false);
  }, [fetchModels]);

  // Revalidate on window focus
  useEffect(() => {
    const onFocus = () => fetchModels(false);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [fetchModels]);

  const setSelection = useCallback((feature, item) => {
    setSelectionState((prev) => {
      const next = { ...prev, features: { ...(prev.features || {}) } };
      if (!feature || feature === "default") {
        if (item) next.default = item;
        else delete next.default;
      } else {
        if (item) next.features[feature] = item;
        else delete next.features[feature];
      }
      try {
        safeLocal.set(STORAGE_KEY, JSON.stringify(next));
      } catch { /* ignore */ }
      return next;
    });
  }, []);

  const getSelection = useCallback(
    (feature) => (feature && selection.features?.[feature]) || selection.default || null,
    [selection]
  );

  const testModel = useCallback(async (provider, modelId) => {
    const { data } = await api.get("/api/health/ai-check", {
      params: { force: "1", provider, model: modelId },
    });
    setModels((prev) =>
      prev.map((model) =>
        model.provider === provider && model.id === modelId
          ? {
              ...model,
              status: data.ok ? "verified" : "failing",
              lastChecked: new Date().toISOString(),
              lastError: data.ok ? null : data.error,
            }
          : model
      )
    );
    return data;
  }, []);

  return (
    <ModelsContext.Provider
      value={{
        models,
        loading,
        notice,
        dismissNotice: () => setNotice(""),
        refreshModels: () => fetchModels(true),
        getSelection,
        setSelection,
        testModel,
      }}
    >
      {children}
    </ModelsContext.Provider>
  );
}

export const useModels = () => useContext(ModelsContext);
