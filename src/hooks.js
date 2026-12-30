import { useState, useCallback, useEffect, useRef } from "react";

// Keep only the newest response, including when switching admin modules.
export function useLoad(loader, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const result = await loader();
      if (id === requestId.current) setData(result);
      return result;
    } catch (e) {
      if (id === requestId.current) setError(e.message);
      return null;
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, deps);
  useEffect(() => {
    setData(null);
    refresh();
    return () => {
      requestId.current += 1;
    };
  }, [refresh]);
  return { data, loading, error, refresh, setError };
}
