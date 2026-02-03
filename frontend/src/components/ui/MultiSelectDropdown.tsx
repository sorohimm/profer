import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckIcon,
  ChevronDownIcon,
  FilterIcon,
  SearchIcon,
  XMarkIcon,
} from "@/components/ui/icons";

export interface MultiSelectOption {
  id: string;
  name: string;
  subtitle?: string;
  enabled?: boolean;
}

export interface MultiSelectDropdownProps<T extends MultiSelectOption> {
  options: T[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  onSearch?: (query: string) => Promise<T[]>;
  debounceMs?: number;
  className?: string;
  showStatusDot?: boolean;
}

export function MultiSelectDropdown<T extends MultiSelectOption>({
  options,
  selectedIds,
  onChange,
  placeholder = "Select items...",
  searchPlaceholder = "Search...",
  onSearch,
  debounceMs = 300,
  className = "",
  showStatusDot = false,
}: MultiSelectDropdownProps<T>) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [searchResults, setSearchResults] = useState<T[]>([]);
  const [searching, setSearching] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Debounce search
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [search, debounceMs]);

  // Search via callback
  useEffect(() => {
    async function doSearch() {
      if (!onSearch || !debouncedSearch.trim()) {
        setSearchResults([]);
        return;
      }

      setSearching(true);
      try {
        const results = await onSearch(debouncedSearch);
        setSearchResults(results);
      } catch (error) {
        console.error("Search failed:", error);
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }

    doSearch();
  }, [debouncedSearch, onSearch]);

  // Options to display: search results if searching, otherwise all options
  const displayOptions =
    debouncedSearch.trim() && onSearch ? searchResults : options;

  // Get selected options
  const selectedOptions = options.filter((o) => selectedIds.includes(o.id));

  // Toggle selection
  const toggleOption = useCallback(
    (id: string) => {
      if (selectedIds.includes(id)) {
        onChange(selectedIds.filter((i) => i !== id));
      } else {
        onChange([...selectedIds, id]);
      }
    },
    [selectedIds, onChange],
  );

  // Remove specific option
  const removeOption = useCallback(
    (id: string) => {
      onChange(selectedIds.filter((i) => i !== id));
    },
    [selectedIds, onChange],
  );

  // Clear all
  const clearAll = useCallback(() => {
    onChange([]);
    setSearch("");
  }, [onChange]);

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      {}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-linear-surface border border-linear-border hover:border-linear-border-hover transition-colors text-left"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <FilterIcon
            className="w-4 h-4 text-text-muted flex-shrink-0"
            size={16}
          />
          {selectedIds.length === 0 ? (
            <span className="text-text-muted text-sm">{placeholder}</span>
          ) : (
            <span className="text-text-primary text-sm">
              {selectedIds.length} selected
            </span>
          )}
        </div>
        <ChevronDownIcon
          className={`w-4 h-4 text-text-muted transition-transform ${isOpen ? "rotate-180" : ""}`}
          size={16}
        />
      </button>

      {}
      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-linear-surface-elevated border border-linear-border rounded-lg shadow-xl overflow-hidden">
          {}
          <div className="p-2 border-b border-linear-border bg-linear-surface-elevated">
            <div className="relative">
              {searching ? (
                <span className="absolute left-3 top-1/2 -translate-y-1/2 loader loader-sm w-4 h-4" />
              ) : (
                <SearchIcon
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted"
                  size={16}
                />
              )}
              <input
                ref={inputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full pl-9 pr-3 py-2 bg-linear-surface border border-linear-border rounded-md text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent-primary"
              />
            </div>
          </div>

          {}
          {selectedOptions.length > 0 && (
            <div className="p-2 border-b border-linear-border bg-linear-surface-elevated">
              <div className="flex flex-wrap gap-1.5">
                {selectedOptions.map((option) => (
                  <span
                    key={option.id}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-accent-primary-muted text-accent-primary text-xs font-medium"
                  >
                    {showStatusDot && (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${option.enabled !== false ? "bg-emerald-400" : "bg-text-muted"}`}
                      />
                    )}
                    {option.name}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeOption(option.id);
                      }}
                      className="ml-0.5 hover:text-white transition-colors"
                      aria-label={`Remove ${option.name}`}
                    >
                      <XMarkIcon className="w-3 h-3" size={12} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {}
          <div className="max-h-64 overflow-y-auto bg-linear-surface-elevated">
            {displayOptions.length === 0 ? (
              <div className="py-8 text-center text-text-muted text-sm">
                {searching
                  ? "Searching..."
                  : search
                    ? "No results found"
                    : "No options available"}
              </div>
            ) : (
              <div className="py-1">
                {displayOptions.map((option) => {
                  const isSelected = selectedIds.includes(option.id);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => toggleOption(option.id)}
                      className={`w-full flex items-center gap-3 px-3 py-2 text-left transition-colors ${
                        isSelected
                          ? "bg-accent-in-muted"
                          : "hover:bg-linear-surface-hover"
                      }`}
                      role="option"
                      aria-selected={isSelected}
                    >
                      {}
                      <div
                        className={`w-4 h-4 rounded border-2 flex items-center justify-center transition-colors flex-shrink-0 ${
                          isSelected
                            ? "bg-accent-in border-accent-in"
                            : "border-text-muted"
                        }`}
                      >
                        {isSelected && (
                          <CheckIcon
                            className="w-2.5 h-2.5 text-white"
                            size={10}
                          />
                        )}
                      </div>

                      {}
                      {showStatusDot && (
                        <span
                          className={`w-2 h-2 rounded-full flex-shrink-0 ${
                            option.enabled !== false
                              ? "bg-emerald-400"
                              : "bg-text-muted"
                          }`}
                        />
                      )}

                      {}
                      <div className="flex-1 min-w-0">
                        <div className="text-sm text-text-primary font-medium truncate">
                          {option.name}
                        </div>
                        {option.subtitle && (
                          <div className="text-xs text-text-muted font-mono truncate">
                            {option.subtitle}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {}
          {selectedIds.length > 0 && (
            <div className="p-2 border-t border-linear-border bg-linear-surface-elevated">
              <button
                type="button"
                onClick={clearAll}
                className="w-full py-1.5 text-xs text-text-muted hover:text-text-secondary transition-colors"
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
