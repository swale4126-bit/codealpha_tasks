import { ChevronLeft, ChevronRight } from 'lucide-react';
import Button from './Button.jsx';

export default function Pagination({
  page,
  totalPages,
  total,
  onPageChange,
  itemLabel = 'items',
  className = '',
}) {
  if (!totalPages || totalPages <= 1) return null;

  return (
    <nav
      aria-label="Pagination"
      className={`mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-5 ${className}`}
    >
      <p className="text-xs font-medium tabular-nums text-slate-500">
        Page {page} of {totalPages}
        {total !== undefined ? ` · ${total} ${itemLabel}` : ''}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
