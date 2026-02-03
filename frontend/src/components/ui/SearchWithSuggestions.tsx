import { useState, useEffect, useRef, useCallback } from "react";
import { SearchIcon, XMarkIcon } from "@/components/ui/icons";
import { targetsApi } from "@/api/profiling/api";

export interface SearchWithSuggestionsProps {
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  onLabelFilter?: (labels: Record<string, string>) => void;
  projectId?: string;
  debounceMs?: number;
  className?: string;
}

interface Suggestion {
  type: "key" | "value";
  text: string;
  key?: string;
}

export function parseSearchQuery(query: string): {
  text: string;
  labels: Record<string, string>;
  partial: { type: "key" | "value"; prefix: string; key?: string } | null;
} {
  const labels: Record<string, string> = {};
  const textParts: string[] = [];
  let partial: { type: "key" | "value"; prefix: string; key?: string } | null =
    null;

  const tokens = query.match(/(?:[^\s"]+|"[^"]*")+/g) || [];

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    const isLast = i === tokens.length - 1;

    if (token.includes("=")) {
      const eqIndex = token.indexOf("=");
      const key = token.slice(0, eqIndex);
      const value = token.slice(eqIndex + 1).replace(/^"|"$/g, "");

      if (isLast && !value) {
        // Partial: user typed "key=" - suggest values
        partial = { type: "value", prefix: "", key };
      } else if (isLast && !query.endsWith(" ")) {
        // User is still typing the value
        partial = { type: "value", prefix: value, key };
      } else if (key && value) {
        labels[key] = value;
      }
    } else if (isLast && !query.endsWith(" ")) {
      partial = { type: "key", prefix: token };
    } else {
      textParts.push(token);
    }
  }

  return {
    text: textParts.join(" "),
    labels,
    partial,
  };
}

export function SearchWithSuggestions({
  placeholder = "Search targets...",
  value,
  onChange,
  onLabelFilter,
  projectId,
  debounceMs = 300,
  className = "",
}: SearchWithSuggestionsProps) {
  const [localValue, setLocalValue] = useState(value);
  const [isFocused, setIsFocused] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [isUserTyping, setIsUserTyping] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();
  const suggestionDebounceRef = useRef<ReturnType<typeof setTimeout>>();
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout>>();
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastCommittedRef = useRef<{
    text: string;
    labels: Record<string, string>;
  }>({ text: "", labels: {} });

  // Sync local value when external value changes, but only if user is not typing
  useEffect(() => {
    if (!isUserTyping && !isFocused) {
      setLocalValue(value);
    }
  }, [value, isUserTyping, isFocused]);

  // Fetch suggestions based on current input
  const fetchSuggestions = useCallback(
    async (query: string) => {
      const parsed = parseSearchQuery(query);

      if (!parsed.partial) {
        // No partial token - only show suggestions if input is completely empty
        if (isFocused && query.trim() === "") {
          setLoading(true);
          try {
            const response = await targetsApi.suggestLabels({
              q: "",
              type: "key",
              projectId,
              limit: 8,
            });
            setSuggestions(
              response.suggestions.map((s) => ({
                type: "key" as const,
                text: s,
              })),
            );
          } catch {
            setSuggestions([]);
          } finally {
            setLoading(false);
          }
        } else {
          setSuggestions([]);
        }
        return;
      }

      setLoading(true);
      try {
        if (parsed.partial.type === "key") {
          const response = await targetsApi.suggestLabels({
            q: parsed.partial.prefix,
            type: "key",
            projectId,
            limit: 8,
          });
          setSuggestions(
            response.suggestions.map((s) => ({
              type: "key" as const,
              text: s,
            })),
          );
        } else {
          const response = await targetsApi.suggestLabels({
            q: parsed.partial.prefix,
            type: "value",
            key: parsed.partial.key,
            projectId,
            limit: 8,
          });
          setSuggestions(
            response.suggestions.map((s) => ({
              type: "value" as const,
              text: s,
              key: parsed.partial!.key,
            })),
          );
        }
      } catch {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    },
    [projectId, isFocused],
  );

  useEffect(() => {
    if (suggestionDebounceRef.current) {
      clearTimeout(suggestionDebounceRef.current);
    }

    if (isFocused) {
      suggestionDebounceRef.current = setTimeout(() => {
        fetchSuggestions(localValue);
      }, 150);
    }

    return () => {
      if (suggestionDebounceRef.current) {
        clearTimeout(suggestionDebounceRef.current);
      }
    };
  }, [localValue, isFocused, fetchSuggestions]);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    debounceRef.current = setTimeout(() => {
      const parsed = parseSearchQuery(localValue);

      const textChanged = parsed.text !== lastCommittedRef.current.text;
      const labelsChanged =
        JSON.stringify(parsed.labels) !==
        JSON.stringify(lastCommittedRef.current.labels);

      if (textChanged || labelsChanged) {
        lastCommittedRef.current = { text: parsed.text, labels: parsed.labels };
        onChange(parsed.text);
        if (onLabelFilter) {
          onLabelFilter(parsed.labels);
        }
      }

      setIsUserTyping(false);
    }, debounceMs);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    };
  }, [localValue, debounceMs, onChange, onLabelFilter]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setLocalValue(e.target.value);
    setSelectedIndex(-1);
    setIsUserTyping(true);

    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
  };

  const handleClear = () => {
    setLocalValue("");
    setIsUserTyping(false);
    lastCommittedRef.current = { text: "", labels: {} };
    onChange("");
    if (onLabelFilter) {
      onLabelFilter({});
    }
    inputRef.current?.focus();
  };

  const handleSuggestionClick = (suggestion: Suggestion) => {
    const parsed = parseSearchQuery(localValue);

    let newValue: string;
    if (suggestion.type === "key") {
      const prefix = parsed.partial?.prefix || "";
      newValue =
        localValue.slice(0, localValue.length - prefix.length) +
        suggestion.text +
        "=";
    } else {
      // Replace partial value with full value
      const prefix = parsed.partial?.prefix || "";
      newValue =
        localValue.slice(0, localValue.length - prefix.length) +
        suggestion.text +
        " ";
    }

    setLocalValue(newValue);
    setIsUserTyping(true);
    setSuggestions([]);
    setSelectedIndex(-1);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      if (suggestions.length > 0) {
        setSuggestions([]);
        setSelectedIndex(-1);
      } else {
        handleClear();
      }
      return;
    }

    if (suggestions.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        prev < suggestions.length - 1 ? prev + 1 : 0,
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        prev > 0 ? prev - 1 : suggestions.length - 1,
      );
    } else if (e.key === "Enter" && selectedIndex >= 0) {
      e.preventDefault();
      handleSuggestionClick(suggestions[selectedIndex]);
    } else if (e.key === "Tab" && suggestions.length > 0) {
      e.preventDefault();
      const idx = selectedIndex >= 0 ? selectedIndex : 0;
      handleSuggestionClick(suggestions[idx]);
    }
  };

  const handleFocus = () => {
    setIsFocused(true);
  };

  const handleBlur = (e: React.FocusEvent) => {
    if (containerRef.current?.contains(e.relatedTarget as Node)) {
      return;
    }
    setTimeout(() => {
      setIsFocused(false);
      setSuggestions([]);
      setSelectedIndex(-1);
    }, 150);
  };

  const showSuggestions = isFocused && suggestions.length > 0;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <SearchIcon
        size={16}
        className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
      />
      <input
        ref={inputRef}
        type="text"
        value={localValue}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onBlur={handleBlur}
        placeholder={placeholder}
        className="w-full h-9 pl-9 pr-8 bg-transparent border border-zinc-800 rounded-md text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-zinc-600 transition-colors"
      />
      {localValue && (
        <button
          type="button"
          onClick={handleClear}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-text-muted hover:text-text-secondary transition-colors"
          aria-label="Clear search"
        >
          <XMarkIcon size={14} />
        </button>
      )}

      {}
      {showSuggestions && (
        <div className="absolute z-50 mt-1 w-full bg-zinc-900 border border-zinc-700 rounded-md shadow-lg overflow-hidden">
          {loading ? (
            <div className="px-3 py-2 text-xs text-text-muted">Loading...</div>
          ) : (
            <ul className="py-1">
              {suggestions.map((suggestion, index) => (
                <li key={`${suggestion.type}-${suggestion.text}`}>
                  <button
                    type="button"
                    onClick={() => handleSuggestionClick(suggestion)}
                    onMouseEnter={() => setSelectedIndex(index)}
                    className={`w-full px-3 py-1.5 text-left text-sm flex items-center gap-2 transition-colors ${
                      index === selectedIndex
                        ? "bg-zinc-800 text-text-primary"
                        : "text-text-secondary hover:bg-zinc-800/50"
                    }`}
                  >
                    {suggestion.type === "key" ? (
                      <>
                        <span className="font-medium text-cyan-400">
                          {suggestion.text}
                        </span>
                        <span className="text-text-muted">=</span>
                      </>
                    ) : (
                      <>
                        <span className="text-text-muted">
                          {suggestion.key}=
                        </span>
                        <span className="font-medium text-emerald-400">
                          {suggestion.text}
                        </span>
                      </>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="px-3 py-1.5 text-[10px] text-text-muted border-t border-zinc-800">
            Type{" "}
            <kbd className="px-1 py-0.5 bg-zinc-800 rounded text-[9px]">
              key=value
            </kbd>{" "}
            to filter by label
          </div>
        </div>
      )}
    </div>
  );
}
