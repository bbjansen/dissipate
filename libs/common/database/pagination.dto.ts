import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';

// ---------------------------------------------------------------------------
// Offset-based pagination (dashboard endpoints)
// ---------------------------------------------------------------------------

export class PaginatedQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  get skip(): number {
    return (this.page - 1) * this.limit;
  }
}

export class PaginatedResponse<T> {
  readonly items: T[];
  readonly total: number;
  readonly page: number;
  readonly limit: number;
  readonly totalPages: number;
  readonly hasNextPage: boolean;
  readonly hasPreviousPage: boolean;

  constructor(items: T[], total: number, page: number, limit: number) {
    this.items = items;
    this.total = total;
    this.page = page;
    this.limit = limit;
    this.totalPages = total > 0 ? Math.ceil(total / limit) : 0;
    this.hasNextPage = page < this.totalPages;
    this.hasPreviousPage = page > 1;
  }
}

/**
 * Parse raw offset-pagination query params and clamp the limit.
 * Returns computed offset and clamped limit.
 */
export function parseOffsetPagination(
  params: { page?: number; limit?: number },
  defaults: { page?: number; limit?: number; maxLimit?: number } = {},
): { page: number; limit: number; offset: number } {
  const page = params.page ?? defaults.page ?? 1;
  const maxLimit = defaults.maxLimit ?? 100;
  const limit = Math.min(params.limit ?? defaults.limit ?? 20, maxLimit);
  const offset = (page - 1) * limit;
  return { page, limit, offset };
}

/**
 * Build a PaginatedResponse from raw query results.
 * Convenience for repositories that don't extend BaseRepository.
 */
export function buildPaginatedResult<T>(
  items: T[],
  total: number,
  page: number,
  limit: number,
): PaginatedResponse<T> {
  return new PaginatedResponse(items, total, page, limit);
}

// ---------------------------------------------------------------------------
// Cursor-based pagination (extension / streaming endpoints)
// ---------------------------------------------------------------------------

export const CURSOR_DEFAULT_LIMIT = 50;
export const CURSOR_MAX_LIMIT = 500;

export class CursorPaginatedQuery {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(500)
  limit: number = CURSOR_DEFAULT_LIMIT;
}

export interface CursorPaginationMeta {
  nextCursor: string | null;
  hasMore: boolean;
  count: number;
}

export class CursorPaginatedResponse<T> {
  readonly data: T[];
  readonly meta: CursorPaginationMeta;

  constructor(data: T[], nextCursor: string | null, hasMore: boolean) {
    this.data = data;
    this.meta = {
      nextCursor,
      hasMore,
      count: data.length,
    };
  }
}

/**
 * Parse raw cursor-pagination query params and clamp the limit.
 */
export function parseCursorPagination(
  params: { cursor?: string; limit?: number },
  defaults: { limit?: number; maxLimit?: number } = {},
): { cursor?: string; limit: number } {
  const maxLimit = defaults.maxLimit ?? CURSOR_MAX_LIMIT;
  const limit = Math.min(params.limit ?? defaults.limit ?? CURSOR_DEFAULT_LIMIT, maxLimit);
  const result: { cursor?: string; limit: number } = { limit };
  if (params.cursor) result.cursor = params.cursor;
  return result;
}

/**
 * Build a CursorPaginatedResponse from raw query results.
 * Pass the requested limit so hasMore can be derived.
 */
export function buildCursorPaginatedResult<T>(
  data: T[],
  requestedLimit: number,
  cursorExtractor: (item: T) => string,
): CursorPaginatedResponse<T> {
  const hasMore = data.length === requestedLimit;
  const nextCursor = hasMore && data.length > 0
    ? cursorExtractor(data[data.length - 1]!)
    : null;
  return new CursorPaginatedResponse(data, nextCursor, hasMore);
}
