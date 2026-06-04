'use client';

import { useRouter } from 'next/navigation';
import { ENTITY_TYPE_COLORS } from './entity-graph';
import type { Entity } from './hooks/use-entities';
import { relativeTime, absoluteTime } from '@/shared/utils/time';
import { DataTable, CellMono, CellLink, type ColumnDef } from '@/shared/components/data-table';

interface Props {
  entities: Entity[];
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  sort: string;
  order: 'asc' | 'desc';
  onSortChange: (col: string) => void;
  onResetSearch?: () => void;
}

function formatTypeLabel(type: string | null | undefined): string {
  if (!type) return 'Unknown';
  return type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

const ENTITY_COLUMNS: ColumnDef<Entity>[] = [
  {
    key: 'name',
    header: 'Name',
    sortable: true,
    render: (row) => <CellLink>{row.name}</CellLink>,
  },
  {
    key: 'type',
    header: 'Type',
    sortable: true,
    render: (row) => {
      const typeKey = row.entity_type ?? row.type ?? '';
      const color = ENTITY_TYPE_COLORS[typeKey] ?? '#6b7280';
      return (
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium"
          style={{ backgroundColor: color + '30', color }}
        >
          <span
            className="inline-block h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: color }}
          />
          {formatTypeLabel(typeKey)}
        </span>
      );
    },
  },
  {
    key: 'mention_count',
    header: 'Mentions',
    sortable: true,
    render: (row) => <CellMono>{row.mention_count.toLocaleString()}</CellMono>,
  },
  {
    key: 'first_seen_at',
    header: 'First Seen',
    sortable: true,
    render: (row) => (
      <span
        className="whitespace-nowrap text-xs text-content-muted"
        title={absoluteTime(row.first_seen_at)}
      >
        {relativeTime(row.first_seen_at)}
      </span>
    ),
  },
  {
    key: 'last_seen_at',
    header: 'Last Seen',
    sortable: true,
    render: (row) => (
      <span
        className="whitespace-nowrap text-xs text-content-muted"
        title={absoluteTime(row.last_seen_at)}
      >
        {relativeTime(row.last_seen_at)}
      </span>
    ),
  },
];

export function EntityTable({
  entities,
  page,
  totalPages,
  onPageChange,
  sort,
  order,
  onSortChange,
}: Props) {
  const router = useRouter();

  return (
    <DataTable<Entity>
      columns={ENTITY_COLUMNS}
      data={entities}
      keyExtractor={(row) => row.entity_id}
      sort={sort}
      order={order}
      onSortChange={onSortChange}
      page={page}
      totalPages={totalPages}
      onPageChange={onPageChange}
      onRowClick={(row) => router.push(`/entities/${encodeURIComponent(row.entity_id)}`)}
    />
  );
}
