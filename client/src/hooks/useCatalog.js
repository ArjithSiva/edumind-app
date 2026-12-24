import { useCallback, useEffect, useState } from "react";
import { api } from "../api";

let cachedCatalog = null;

/**
 * Loads the study catalog (streams -> programmes/courses -> subjects + valid yearOptions)
 * directly from GET /api/catalog on the server.
 */
export function useCatalog() {
  const [catalog, setCatalog] = useState(cachedCatalog);
  const [loading, setLoading] = useState(!cachedCatalog);
  const [error, setError] = useState("");

  const fetchCatalog = useCallback((force = false) => {
    if (cachedCatalog && !force) return Promise.resolve();
    setLoading(true);
    setError("");
    return api
      .get("/api/catalog")
      .then(({ data }) => {
        if (data?.streams?.length) {
          cachedCatalog = data;
          setCatalog(data);
        }
      })
      .catch(() => {
        setError("Couldn't load study catalog from server.");
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!cachedCatalog) fetchCatalog();
  }, [fetchCatalog]);

  return {
    catalog,
    loading,
    error,
    reload: () => fetchCatalog(true),
  };
}
