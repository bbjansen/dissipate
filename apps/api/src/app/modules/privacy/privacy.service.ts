// apps/api/src/app/modules/privacy/privacy.service.ts
import { Injectable } from '@nestjs/common';

const DSAR_TTL_SECONDS = 90 * 24 * 60 * 60; // 90 days

@Injectable()
export class PrivacyService {
  constructor(
    private readonly db: any,
    private readonly redis: any,
    private readonly notifier: any
  ) {}

  bandObservationCount(count: number): string {
    if (count <= 10) return '1-10';
    if (count <= 100) return '11-100';
    if (count <= 1000) return '101-1000';
    return '>1000';
  }

  async getScoreInfo(pseudonym: string) {
    const record = await this.db.findByPseudonym(pseudonym);
    if (!record) {
      return {
        pseudonym,
        record_exists: false,
        earliest_observation: null,
        latest_observation: null,
        observation_count_band: null,
        campaign_membership: null,
        score_suppressed: null,
        data_categories: null,
        lawful_basis: null,
        retention_policy_url: null,
      };
    }

    const pendingDsar = await this.redis.get(`dsar:pending:${pseudonym}`);
    const score_suppressed = pendingDsar !== null || record.score_suppressed;

    return {
      pseudonym,
      record_exists: true,
      earliest_observation: record.earliest_observation?.split('T')[0] ?? null,
      latest_observation: record.latest_observation?.split('T')[0] ?? null,
      observation_count_band: this.bandObservationCount(record.observation_count),
      campaign_membership: record.campaign_membership,
      score_suppressed,
      data_categories: record.data_categories,
      lawful_basis: 'legitimate_interest (Art. 6(1)(f))',
      retention_policy_url: 'https://dissipate.io/privacy/retention-policy',
    };
  }

  async submitObjection(dto: {
    request_type: string;
    contact_email: string;
    description: string;
    account_pseudonym?: string;
    privacy_notice_acknowledged: boolean;
  }) {
    const slaDeadline = new Date();
    slaDeadline.setDate(slaDeadline.getDate() + 30);

    const dsarCase = await this.db.createDsarCase({
      request_type: dto.request_type,
      contact_email: dto.contact_email,
      description: dto.description,
      account_pseudonym: dto.account_pseudonym,
      status: 'received',
      sla_deadline: slaDeadline.toISOString(),
    });

    if (dto.account_pseudonym) {
      await this.redis.set(
        `dsar:pending:${dto.account_pseudonym}`,
        dsarCase.dsar_case_id,
        DSAR_TTL_SECONDS
      );
    }

    await this.notifier.sendAcknowledgement(dto.contact_email, {
      dsar_case_id: dsarCase.dsar_case_id,
      case_reference: dsarCase.case_reference,
      sla_deadline: dsarCase.sla_deadline,
    });

    return {
      dsar_case_id: dsarCase.dsar_case_id,
      status: 'received' as const,
      sla_deadline: dsarCase.sla_deadline,
      sla_extension_available: true,
      case_reference: dsarCase.case_reference,
      next_steps: 'A Dissipate analyst will review your objection within 30 days.',
      supervisory_authority_info: 'ICO (UK): https://ico.org.uk',
    };
  }
}
