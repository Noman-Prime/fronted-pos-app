import { useState, useCallback, useEffect } from "react";
export function useLoad(loader, deps = []) {
  const [data, setData] = useState(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await loader();
      setData(result);
      return result;
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      setLoading(false);
    }
  }, deps);
  useEffect(() => {
    refresh();
  }, [refresh]);
  return { data, loading, error, refresh, setError };
}
