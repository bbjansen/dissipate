// libs/domain/src/auth/jwt-payload.interface.ts
export type AnalystRole = 'analyst' | 'guardian' | 'staff' | 'public' | 'community';

export interface JwtAccessPayload {
  sub: string;
  role: AnalystRole;
  trust_score_band: 'A' | 'B' | 'C' | 'D';
  iat: number;
  exp: number;
  jti: string;
}

export interface CommunityJwtPayload extends JwtAccessPayload {
  role: 'community';
  x_handle: string;
  collector_tier: number;
}

export interface JwtRefreshPayload {
  sub: string;
  jti: string;
  iat: number;
  exp: number;
}
