export interface PaginatedResult<T> {
  items: T[]
  safePage: number
  totalPages: number
  startIndex: number
  endIndex: number
}

export function paginateItems<T>(items: T[], page: number, pageSize: number): PaginatedResult<T> {
  const safeSize = Math.max(1, pageSize)
  const totalPages = Math.max(1, Math.ceil(items.length / safeSize))
  const safePage = Math.min(Math.max(1, page), totalPages)
  const start = (safePage - 1) * safeSize
  const sliced = items.slice(start, start + safeSize)
  return {
    items: sliced,
    safePage,
    totalPages,
    startIndex: items.length === 0 ? 0 : start + 1,
    endIndex: start + sliced.length,
  }
}
