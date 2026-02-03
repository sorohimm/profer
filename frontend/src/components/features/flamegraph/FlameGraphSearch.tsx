import React, { memo, useCallback, useEffect, useRef, useState } from "react";
import { SearchIcon, XMarkIcon } from "@/components/ui/icons";
import type { FunctionMatch } from "./types";
import { formatPercent } from "./utils/format";

interface FlameGraphSearchProps {
  query: string;
  results: FunctionMatch[];
  matchedCount: number;
  matchedPercent: number;
  isSearching: boolean;
  onQueryChange: (query: string) => void;
  onSelect: (result: FunctionMatch) => void;
  onClear: () => void;
  onFocusChange?: (focused: boolean) => void;
}

const FlameGraphSearchComponent: React.FC<FlameGraphSearchProps> = ({
  query,
  results,
  matchedCount,
  matchedPercent,
  isSearching,
  onQueryChange,
  onSelect,
  onClear,
  onFocusChange,
}) => {
  const [showDropdown, setShowDropdown] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onQueryChange(e.target.value);
    },
    [onQueryChange],
  );

  const handleSelect = useCallback(
    (result: FunctionMatch) => {
      onQueryChange(result.name);
      setShowDropdown(false);
      onSelect(result);
    },
    [onQueryChange, onSelect],
  );

  const handleClear = useCallback(() => {
    onClear();
    setShowDropdown(false);
    inputRef.current?.focus();
  }, [onClear]);

  const handleFocus = useCallback(() => {
    if (results.length > 0 && query.length >= 2) {
      setShowDropdown(true);
    }
    onFocusChange?.(true);
  }, [results, query, onFocusChange]);

  const handleBlur = useCallback(() => {
    onFocusChange?.(false);
  }, [onFocusChange]);

  useEffect(() => {
    if (document.activeElement === inputRef.current) {
      setShowDropdown(results.length > 0 && query.length >= 2);
    } else {
      setShowDropdown(false);
    }
  }, [results, query]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setShowDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (container) {
      (container as any).__focusInput = () => inputRef.current?.focus();
    }
  }, []);

  return (
    <div ref={containerRef} className="flex-1 min-w-64 relative">
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={handleChange}
          onFocus={handleFocus}
          onBlur={handleBlur}
          placeholder="Search functions... (press /)"
          className="w-full px-3 py-2 rounded-lg text-sm text-text-primary bg-linear-surface border border-linear-border focus:border-linear-border-hover outline-none ring-0 transition-colors placeholder:text-text-muted"
          style={{
            paddingLeft: "2.5rem",
            paddingRight: query ? "2.5rem" : undefined,
          }}
          aria-label="Search functions"
          aria-expanded={showDropdown}
          aria-controls="flamegraph-search-results"
          role="combobox"
        />
        <SearchIcon
          size={16}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
          aria-hidden="true"
        />
        {query && (
          <button
            onClick={handleClear}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text-secondary"
            aria-label="Clear search"
          >
            <XMarkIcon size={16} />
          </button>
        )}
      </div>

      {}
      {isSearching && (
        <div className="flex items-center gap-2 mt-1 text-xs text-text-muted">
          <span>{matchedCount} matches</span>
          <span className="text-text-disabled">&middot;</span>
          <span className="text-accent-primary font-mono">
            {formatPercent(matchedPercent)} of total
          </span>
        </div>
      )}

      {}
      {showDropdown && results.length > 0 && (
        <ul
          id="flamegraph-search-results"
          className="absolute top-full left-0 right-0 mt-1 rounded-lg overflow-hidden z-50 max-h-[300px] overflow-y-auto"
          style={{
            background: "#0d1210",
            border: "1px solid rgba(120, 160, 140, 0.15)",
            boxShadow:
              "0 8px 32px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(120, 160, 140, 0.05)",
          }}
          role="listbox"
          aria-label="Search results"
        >
          {results.map((result, idx) => (
            <li key={idx} role="option" aria-selected={false}>
              <button
                className="flex items-center justify-between w-full px-3 py-2.5 text-left transition-colors"
                style={{
                  borderBottom:
                    idx < results.length - 1
                      ? "1px solid rgba(120, 160, 140, 0.08)"
                      : "none",
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.background = "#141a17")
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.background = "transparent")
                }
                onClick={() => handleSelect(result)}
              >
                <span className="font-mono text-[11px] text-text-primary truncate flex-1 mr-3">
                  {result.name}
                </span>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="font-mono text-[11px] text-accent-primary">
                    {formatPercent(result.percent)}
                  </span>
                  {result.count > 1 && (
                    <span className="text-[10px] text-text-disabled">
                      x{result.count}
                    </span>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const FlameGraphSearch = memo(FlameGraphSearchComponent);
FlameGraphSearch.displayName = "FlameGraphSearch";
