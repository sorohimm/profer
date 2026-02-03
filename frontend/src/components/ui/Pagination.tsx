import { ChevronLeftIcon, ChevronRightIcon } from "@/components/ui/icons";

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  itemsPerPage: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
  className?: string;
}

export function Pagination({
  currentPage,
  totalPages,
  totalItems,
  itemsPerPage,
  onPageChange,
  itemLabel = "items",
  className = "",
}: PaginationProps) {
  if (totalPages <= 0) return null;

  const startItem = (currentPage - 1) * itemsPerPage + 1;
  const endItem = Math.min(currentPage * itemsPerPage, totalItems);

  return (
    <div className={`flex items-center justify-between ${className}`}>
      <span className="text-sm text-text-muted">
        Showing {startItem}-{endItem} of {totalItems} {itemLabel}
      </span>

      <nav className="flex items-center gap-1" aria-label="Pagination">
        {}
        <button
          className="pagination-btn"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage === 1}
          aria-label="Previous page"
        >
          <ChevronLeftIcon className="w-4 h-4" size={16} aria-hidden="true" />
        </button>

        {}
        {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => {
          const showPage =
            page === 1 ||
            page === totalPages ||
            Math.abs(page - currentPage) <= 1;

          if (!showPage) {
            if (page === 2 && currentPage > 3) {
              return (
                <span
                  key={page}
                  className="px-2 text-text-muted"
                  aria-hidden="true"
                >
                  ...
                </span>
              );
            }
            if (page === totalPages - 1 && currentPage < totalPages - 2) {
              return (
                <span
                  key={page}
                  className="px-2 text-text-muted"
                  aria-hidden="true"
                >
                  ...
                </span>
              );
            }
            return null;
          }

          return (
            <button
              key={page}
              className={`pagination-num ${currentPage === page ? "active" : ""}`}
              onClick={() => onPageChange(page)}
              disabled={totalPages === 1}
              aria-label={`Page ${page}`}
              aria-current={currentPage === page ? "page" : undefined}
            >
              {page}
            </button>
          );
        })}

        {}
        <button
          className="pagination-btn"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage === totalPages}
          aria-label="Next page"
        >
          <ChevronRightIcon className="w-4 h-4" size={16} aria-hidden="true" />
        </button>
      </nav>
    </div>
  );
}
