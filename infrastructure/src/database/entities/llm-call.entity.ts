import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

/**
 * Per-call telemetry for every LLM invocation across services (Claude proxy,
 * analysis pipeline, deep analysis). Source of truth for FinOps dashboards
 * (`mv_llm_daily_costs` rolls this up).
 */
@Entity({ name: 'llm_calls' })
@Index('idx_llm_calls_created', ['created_at'])
@Index('idx_llm_calls_service', ['service', 'created_at'])
@Index('idx_llm_calls_provider', ['provider', 'created_at'])
@Index('idx_llm_calls_obs', ['observation_id'], { where: '"observation_id" IS NOT NULL' })
export class LlmCall {
  @PrimaryGeneratedColumn('uuid', { name: 'call_id' })
  call_id: string;

  @Column({ name: 'observation_id', type: 'uuid', nullable: true })
  observation_id: string | null;

  @Column({ name: 'campaign_id', type: 'uuid', nullable: true })
  campaign_id: string | null;

  @Column({ name: 'service', type: 'text' })
  service: string;

  @Column({ name: 'tier', type: 'text' })
  tier: string;

  @Column({ name: 'provider', type: 'text' })
  provider: string;

  @Column({ name: 'model', type: 'text' })
  model: string;

  @Column({ name: 'input_tokens', type: 'integer', default: 0 })
  input_tokens: number;

  @Column({ name: 'output_tokens', type: 'integer', default: 0 })
  output_tokens: number;

  @Column({
    name: 'total_tokens',
    type: 'integer',
    generatedType: 'STORED',
    asExpression: 'input_tokens + output_tokens',
  })
  total_tokens: number;

  @Column({ name: 'latency_ms', type: 'integer', default: 0 })
  latency_ms: number;

  @Column({ name: 'cache_hit', type: 'boolean', default: false })
  cache_hit: boolean;

  @Column({ name: 'success', type: 'boolean', default: true })
  success: boolean;

  @Column({ name: 'error', type: 'text', nullable: true })
  error: string | null;

  @Column({ name: 'real_cost_usd', type: 'numeric', precision: 10, scale: 6, default: 0 })
  real_cost_usd: string;

  @Column({ name: 'imputed_cost_usd', type: 'numeric', precision: 10, scale: 6, default: 0 })
  imputed_cost_usd: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  created_at: Date;
}
