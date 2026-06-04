'use client';

import { useRouter } from 'next/navigation';
import type { Account } from './account.types';
import { truncateHash, formatRelativeTime, PLATFORM_BADGES } from './account.types';
import {
  DataTable,
  CellScore,
  CellBadge,
  CellMono,
  CellLink,
  type ColumnDef,
} from '@/shared/components/data-table';

interface Props {
  accounts: Account[];
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  sort: string;
  order: 'asc' | 'desc';
  onSortChange: (col: string) => void;
}

function formatPlatformLabel(p: string): string {
  return p.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

const ACCOUNT_COLUMNS: ColumnDef<Account>[] = [
  {
    key: 'pseudonym',
    header: 'Pseudonym',
    render: (row) => <CellLink>{truncateHash(row.pseudonym ?? row.platform_author_id)}</CellLink>,
  },
  {
    key: 'platform',
    header: 'Platform',
    render: (row) => {
      const badge = PLATFORM_BADGES[row.platform] ?? {
        bg: 'bg-gray-800',
        text: 'text-content',
        dot: 'bg-gray-500',
      };
      return (
        <CellBadge color={`${badge.bg} ${badge.text}`} dotColor={badge.dot}>
          {formatPlatformLabel(row.platform)}
        </CellBadge>
      );
    },
  },
  {
    key: 'automation_score',
    header: 'Automation',
    sortable: true,
    render: (row) => <CellScore value={row.automation_score ?? 0} />,
  },
  {
    key: 'coordination_score',
    header: 'Coordination',
    sortable: true,
    render: (row) => <CellScore value={row.coordination_score ?? 0} />,
  },
  {
    key: 'observation_count',
    header: 'Observations',
    sortable: true,
    render: (row) => <CellMono>{row.observation_count.toLocaleString()}</CellMono>,
  },
  {
    key: 'last_seen_at',
    header: 'Last Seen',
    sortable: true,
    render: (row) => (
      <span className="whitespace-nowrap text-xs text-content-muted">
        {formatRelativeTime(row.last_seen_at)}
      </span>
    ),
  },
];

export function AccountTable({
  accounts,
  page,
  totalPages,
  onPageChange,
  sort,
  order,
  onSortChange,
}: Props) {
  const router = useRouter();

  return (
    <DataTable<Account>
      columns={ACCOUNT_COLUMNS}
      data={accounts}
      keyExtractor={(row) => row.id}
      sort={sort}
      order={order}
      onSortChange={onSortChange}
      page={page}
      totalPages={totalPages}
      onPageChange={onPageChange}
      onRowClick={(row) => router.push(`/accounts/${row.platform_author_id}`)}
    />
  );
}
