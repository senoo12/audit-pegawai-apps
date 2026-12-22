import './TablePagination.css'

interface TablePaginationProps {
  totalItems: number
  page: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange?: (pageSize: number) => void
  pageSizeOptions?: number[]
  itemLabel?: string
}

const DEFAULT_PAGE_SIZES = [5, 8, 10, 20, 50]

function visiblePages(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages: (number | 'ellipsis')[] = [1]
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)
  if (start > 2) pages.push('ellipsis')
  for (let p = start; p <= end; p++) pages.push(p)
  if (end < total - 1) pages.push('ellipsis')
  pages.push(total)
  return pages
}

export function TablePagination({
  totalItems,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = DEFAULT_PAGE_SIZES,
  itemLabel = 'data',
}: TablePaginationProps) {
  if (totalItems === 0) return null

  const totalPages = Math.max(1, Math.ceil(totalItems / Math.max(1, pageSize)))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const start = (safePage - 1) * pageSize + 1
  const end = Math.min(totalItems, safePage * pageSize)
  const options = pageSizeOptions.includes(pageSize)
    ? pageSizeOptions
    : [...pageSizeOptions, pageSize].sort((a, b) => a - b)

  return (
    <div className="tbl-pag" role="navigation" aria-label={`Navigasi halaman ${itemLabel}`}>
      <div className="tbl-pag__info">
        Menampilkan <strong>{start}–{end}</strong> dari <strong>{totalItems}</strong> {itemLabel}
      </div>
      <div className="tbl-pag__controls">
        {onPageSizeChange && (
          <label className="tbl-pag__size">
            <span>Per halaman</span>
            <select
              value={pageSize}
              aria-label={`Jumlah ${itemLabel} per halaman`}
              onChange={(event) => {
                onPageSizeChange(Number(event.target.value))
                onPageChange(1)
              }}
            >
              {options.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </label>
        )}
        <div className="tbl-pag__buttons">
          <button
            type="button"
            className="tbl-pag__btn"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            aria-label="Halaman sebelumnya"
          >
            ‹
          </button>
          {visiblePages(safePage, totalPages).map((entry, idx) =>
            entry === 'ellipsis' ? (
              <span key={`e-${idx}`} className="tbl-pag__ellipsis" aria-hidden="true">…</span>
            ) : (
              <button
                key={entry}
                type="button"
                className={`tbl-pag__btn${entry === safePage ? ' is-active' : ''}`}
                aria-current={entry === safePage ? 'page' : undefined}
                onClick={() => onPageChange(entry)}
              >
                {entry}
              </button>
            ),
          )}
          <button
            type="button"
            className="tbl-pag__btn"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            aria-label="Halaman berikutnya"
          >
            ›
          </button>
        </div>
      </div>
    </div>
  )
}
