'use client';

import { PanelShellBasic } from '@/shared/components/PanelShell';
import { useNetworkContext } from '../NetworkContext';
import { NetworkTimeSlider } from '../NetworkTimeSlider';

export function NetworkTimeSliderPanel() {
  const { earliestTimestamp, handleTimeWindowChange, isLoading } = useNetworkContext();

  if (!earliestTimestamp) {
    return (
      <PanelShellBasic>
        <p className="text-xs text-content-muted">No timeline data</p>
      </PanelShellBasic>
    );
  }

  return (
    <PanelShellBasic>
      <NetworkTimeSlider
        earliestTimestamp={earliestTimestamp}
        onTimeWindowChange={handleTimeWindowChange}
        isLoading={isLoading}
      />
    </PanelShellBasic>
  );
}
