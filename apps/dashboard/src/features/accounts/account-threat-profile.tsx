'use client';

import clsx from 'clsx';
import type { Account } from './account.types';
import { UnifiedThreatScore } from './account-threat-score';

type Classification = 'Bot' | 'Coordinated Actor' | 'Amplifier' | 'Suspicious' | 'Low Risk';
type RiskLevel = 'HIGH' | 'MEDIUM' | 'LOW';

interface ThreatProfile {
  classification: Classification;
  riskLevel: RiskLevel;
  indicators: Indicator[];
}

interface Indicator {
  label: string;
  icon: string;
  severity: 'high' | 'medium' | 'low';
}

const RISK_BADGE: Record<RiskLevel, { bg: string; text: string }> = {
  HIGH: { bg: 'bg-red-900/50 border-red-500/40', text: 'text-red-300' },
  MEDIUM: { bg: 'bg-amber-900/50 border-amber-500/40', text: 'text-amber-300' },
  LOW: { bg: 'bg-emerald-900/50 border-emerald-500/40', text: 'text-emerald-300' },
};

const CLASSIFICATION_STYLE: Record<Classification, { bg: string; text: string; dot: string }> = {
  Bot: { bg: 'bg-red-900/30', text: 'text-red-300', dot: 'bg-red-400' },
  'Coordinated Actor': { bg: 'bg-orange-900/30', text: 'text-orange-300', dot: 'bg-orange-400' },
  Amplifier: { bg: 'bg-amber-900/30', text: 'text-amber-300', dot: 'bg-amber-400' },
  Suspicious: { bg: 'bg-yellow-900/30', text: 'text-yellow-300', dot: 'bg-yellow-400' },
  'Low Risk': { bg: 'bg-emerald-900/30', text: 'text-emerald-300', dot: 'bg-emerald-400' },
};

const SEVERITY_COLOR: Record<Indicator['severity'], string> = {
  high: 'text-red-400',
  medium: 'text-amber-400',
  low: 'text-content-secondary',
};

const SEVERITY_DOT: Record<Indicator['severity'], string> = {
  high: 'bg-red-400',
  medium: 'bg-amber-400',
  low: 'bg-gray-500',
};

function computeThreatProfile(account: Account): ThreatProfile {
  const auto = account.automation_score ?? 0;
  const coord = account.coordination_score ?? 0;
  const burst = account.burst_score ?? 0;
  const regularity = account.posting_regularity ?? 0;
  const obsCount = account.observation_count ?? 0;

  const indicators: Indicator[] = [];

  if (auto > 0.6) {
    indicators.push({
      label: `High automation score (${auto.toFixed(2)})`,
      icon: 'M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
      severity: auto >= 0.8 ? 'high' : 'medium',
    });
  }

  if (coord > 0.6) {
    indicators.push({
      label: `High coordination score (${coord.toFixed(2)})`,
      icon: 'M13 10V3L4 14h7v7l9-11h-7z',
      severity: coord >= 0.8 ? 'high' : 'medium',
    });
  }

  if (burst > 0.5) {
    indicators.push({
      label: 'Burst posting detected',
      icon: 'M13 7h8m0 0v8m0-8l-8 8-4-4-6 6',
      severity: burst >= 0.8 ? 'high' : 'medium',
    });
  }

  if (regularity > 0.7) {
    indicators.push({
      label: 'Regular posting pattern',
      icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
      severity: regularity >= 0.9 ? 'high' : 'medium',
    });
  }

  if (obsCount < 3) {
    indicators.push({
      label: 'Low observation count',
      icon: 'M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z',
      severity: 'low',
    });
  }

  let classification: Classification;
  let riskLevel: RiskLevel;

  if (auto >= 0.8 && coord >= 0.6) {
    classification = 'Bot';
    riskLevel = 'HIGH';
  } else if (coord >= 0.8) {
    classification = 'Coordinated Actor';
    riskLevel = 'HIGH';
  } else if (auto >= 0.6 && coord >= 0.3) {
    classification = 'Amplifier';
    riskLevel = 'MEDIUM';
  } else if (auto >= 0.6 || coord >= 0.6) {
    classification = 'Suspicious';
    riskLevel = 'MEDIUM';
  } else {
    classification = 'Low Risk';
    riskLevel = 'LOW';
  }

  return { classification, riskLevel, indicators };
}

interface Props {
  account: Account;
}

export function AccountThreatProfile({ account }: Props) {
  const profile = computeThreatProfile(account);
  const classStyle = CLASSIFICATION_STYLE[profile.classification];
  const riskStyle = RISK_BADGE[profile.riskLevel];

  return (
    <div className="space-y-4">
      {/* Unified backend-derived threat score (falls back to the local
          classification below when the account has no server score yet). */}
      <UnifiedThreatScore platformAuthorId={account.platform_author_id} />

      {/* Classification + Risk Level */}
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className={clsx('flex items-center gap-2 rounded-lg px-3 py-2', classStyle.bg)}>
          <span className={clsx('h-2 w-2 rounded-full', classStyle.dot)} />
          <span className={clsx('text-xs font-bold', classStyle.text)}>
            {profile.classification}
          </span>
        </div>
        <span
          className={clsx(
            'rounded-lg border px-3 py-1.5 text-xs font-bold tracking-wider',
            riskStyle.bg,
            riskStyle.text
          )}
        >
          {profile.riskLevel} RISK
        </span>
      </div>

      {/* Behavioral Indicators */}
      {profile.indicators.length > 0 ? (
        <div className="space-y-2">
          <h4 className="text-[10px] font-semibold uppercase tracking-wider text-content-muted">
            Behavioral Indicators
          </h4>
          {profile.indicators.map((indicator, idx) => (
            <div
              key={idx}
              className="flex items-center gap-2.5 rounded-lg bg-gray-800/40 px-3 py-2"
            >
              <span
                className={clsx(
                  'h-1.5 w-1.5 flex-shrink-0 rounded-full',
                  SEVERITY_DOT[indicator.severity]
                )}
              />
              <svg
                className={clsx('h-3.5 w-3.5 flex-shrink-0', SEVERITY_COLOR[indicator.severity])}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d={indicator.icon} />
              </svg>
              <span className={clsx('text-xs', SEVERITY_COLOR[indicator.severity])}>
                {indicator.label}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-xs text-content-muted">No behavioral indicators triggered.</p>
      )}
    </div>
  );
}
