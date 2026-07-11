'use client';

import { useCallback, useState } from 'react';
import { PanelShell } from '@/shared/components/panel-shell';
import { useCampaignListData } from '../hooks/use-campaign-list-data';
import { CampaignListRow } from '../campaign-list-row';
import { useBookmarks } from '@/shared/hooks/use-bookmarks.hook';
import { useToast } from '@/shared/components/toast-provider';

export function CampaignListPanel() {
  const state = useCampaignListData();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const { toggleBookmark, isBookmarked } = useBookmarks();
  const { toast } = useToast();

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  return (
    <PanelShell
      state={state}
      emptyMessage="No campaigns detected yet"
      emptyHint="The detection pipeline is monitoring continuously — clusters can take hours to form. Check Live Feed for real-time signals."
    >
      {({ campaigns }) => (
        <div className="space-y-2">
          <div className="flex items-center gap-3 px-4 py-2 text-xs text-content-muted">
            <span className="font-medium">
              {campaigns.length} campaign{campaigns.length !== 1 ? 's' : ''}
            </span>
          </div>
          {campaigns.map((c) => (
            <CampaignListRow
              key={c.campaign_id}
              campaign={c}
              selected={selectedIds.has(c.campaign_id)}
              onToggleSelect={toggleSelect}
              bulkMode={selectedIds.size > 0}
              bookmarked={isBookmarked(c.campaign_id)}
              onToggleBookmark={(cid: string) => {
                const was = isBookmarked(cid);
                toggleBookmark(cid);
                toast(was ? 'Bookmark removed' : 'Campaign bookmarked', 'success');
              }}
            />
          ))}
        </div>
      )}
    </PanelShell>
  );
}
