export interface ProviderConfig {
  enabled: boolean;
  priority: number;
  triage_model: string;
  full_model: string;
}

export interface ProvidersMap {
  claude: ProviderConfig;
  openai: ProviderConfig;
}

export interface RateLimits {
  max_concurrent: number;
  max_rpm: number;
  batch_size: number;
  batch_timeout_s: number;
}
