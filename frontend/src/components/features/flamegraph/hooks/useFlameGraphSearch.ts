import { useCallback, useMemo, useState } from "react";
import type { FlameNode } from "@/api";
import type { FunctionMatch } from "../types";
import { searchFunctions } from "../utils/layout";

export function useFlameGraphSearch(data: FlameNode | null) {
  const [query, setQuery] = useState("");

  const rootValue = data?.value || 1;

  /** Search results */
  const results: FunctionMatch[] = useMemo(() => {
    if (!data || query.length < 2) return [];
    return searchFunctions(data, query, rootValue);
  }, [data, query, rootValue]);

  /** Set of matched function names for fast lookup */
  const matchedNames: Set<string> = useMemo(() => {
    if (query.length < 2) return new Set();
    // Collect all names that match (not just top results)
    const names = new Set<string>();
    const queryLower = query.toLowerCase();
    function traverse(n: FlameNode): void {
      if (n.name && n.name.toLowerCase().includes(queryLower)) {
        names.add(n.name);
      }
      n.children?.forEach(traverse);
    }
    if (data) traverse(data);
    return names;
  }, [data, query]);

  /** Check if a frame name matches the search */
  const isMatch = useCallback(
    (name: string): boolean => {
      return matchedNames.has(name);
    },
    [matchedNames],
  );

  /** Whether search is active */
  const isSearching = query.length >= 2;

  /** Total percentage of matched frames (by self-time) */
  const matchedPercent = useMemo(() => {
    if (!isSearching || !data) return 0;
    let total = 0;
    const queryLower = query.toLowerCase();
    function traverse(n: FlameNode): void {
      if (n.name && n.name.toLowerCase().includes(queryLower)) {
        total += n.self;
      }
      n.children?.forEach(traverse);
    }
    traverse(data);
    return rootValue > 0 ? (total / rootValue) * 100 : 0;
  }, [data, query, isSearching, rootValue]);

  /** Number of matched frames */
  const matchedCount = matchedNames.size;

  const updateQuery = useCallback((newQuery: string) => {
    setQuery(newQuery);
  }, []);

  const clearSearch = useCallback(() => {
    setQuery("");
  }, []);

  return {
    query,
    results,
    isSearching,
    isMatch,
    matchedCount,
    matchedPercent,
    updateQuery,
    clearSearch,
  };
}
