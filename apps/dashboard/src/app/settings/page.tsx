'use client';

import { useConfigList } from '@/features/settings/hooks/use-config';
import { LoadingSkeleton } from '@/shared/components/loading-skeleton';
import { PageHeader } from '@/shared/components/page-header';
import { ApiKeysSection } from './_components/api-keys-section';
import { LlmProvidersSection } from './_components/llm-providers-section';
import { PipelineSection } from './_components/pipeline-section';
import { PrivacySection } from './_components/privacy-section';
import { SettingsErrorState } from './_components/settings-error-state';
import { SystemStatusSection } from './_components/system-status-section';

export default function SettingsPage() {
  const { data: configs, isLoading, isError, refetch } = useConfigList();

  const configMap = new Map<string, unknown>();
  if (configs) {
    for (const row of configs) {
      configMap.set(row.key, row.value);
    }
  }

  if (isError) {
    return <SettingsErrorState onRetry={refetch} />;
  }

  return (
    <div className="flex flex-col min-h-screen">
      <PageHeader
        title="Settings"
        subtitle="Manage system configuration, model providers, and privacy controls"
      />

      <div className="space-y-6 p-6">
        {isLoading ? (
          <LoadingSkeleton count={3} className="h-48" />
        ) : (
          <>
            <SystemStatusSection configMap={configMap} />
            <ApiKeysSection configMap={configMap} />
            <LlmProvidersSection configMap={configMap} />
            <PipelineSection configMap={configMap} />
            <PrivacySection configMap={configMap} />
          </>
        )}
      </div>
    </div>
  );
}
