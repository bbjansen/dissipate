import type { CampaignDto } from '@/features/campaigns/campaign.types';

interface Props {
  campaign: CampaignDto;
  isGuardian: boolean;
  onConfirm: () => void;
  onDispute: () => void;
  onRetract: () => void;
  onDefer: () => void;
}

export function ReviewActionButtons({
  campaign,
  isGuardian,
  onConfirm,
  onDispute,
  onRetract,
  onDefer,
}: Props) {
  const disabled = !isGuardian;
  const title = disabled ? `Guardian rank (trust score ≥ 0.8) required` : undefined;

  return (
    <div className="flex flex-wrap gap-2">
      <button
        onClick={onConfirm}
        disabled={disabled || campaign.status === 'confirmed'}
        title={title}
        className="rounded-lg bg-green-600 px-4 py-2 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-40"
      >
        Confirm CIB
      </button>
      <button
        onClick={onDispute}
        disabled={disabled}
        title={title}
        className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-40"
      >
        Dispute
      </button>
      <button
        onClick={onRetract}
        disabled={disabled}
        title={title}
        className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-40"
      >
        Retract
      </button>
      <button
        onClick={onDefer}
        className="rounded-lg bg-gray-700 px-4 py-2 text-xs text-content hover:bg-gray-600"
      >
        Defer 24h
      </button>
    </div>
  );
}
