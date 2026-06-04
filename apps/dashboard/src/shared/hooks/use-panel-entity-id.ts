'use client';

import { useState, useCallback } from 'react';

/**
 * Hook for panels in the universal workspace that need an entity ID.
 * Shows a prompt to paste an ID, then stores it for the panel's lifetime.
 */
export function usePanelEntityId() {
  const [entityId, setEntityId] = useState<string | null>(null);

  const submitId = useCallback((id: string) => {
    setEntityId(id);
  }, []);

  const clearId = useCallback(() => {
    setEntityId(null);
  }, []);

  return { entityId, submitId, clearId };
}
