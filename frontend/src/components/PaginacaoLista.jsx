
import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function PaginacaoLista({
  page = 1,
  hasMore = false,
  loading = false,
  onPageChange,
}) {
  return (
    <div className="paginacao-lista">
      <button
        type="button"
        className="secondary"
        disabled={page <= 1 || loading}
        onClick={() => onPageChange(page - 1)}
      >
        <ChevronLeft size={16} />
        Anterior
      </button>

      <span className="paginacao-info">
        Página {page}
      </span>

      <button
        type="button"
        className="secondary"
        disabled={!hasMore || loading}
        onClick={() => onPageChange(page + 1)}
      >
        Próxima
        <ChevronRight size={16} />
      </button>
    </div>
  );
}
