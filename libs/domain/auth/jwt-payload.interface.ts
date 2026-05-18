// libs/domain/auth/jwt-payload.interface.ts
export type AnalystRole = 'analyst' | 'guardian' | 'staff' | 'public';

export interface JwtAccessPayload {
  sub: string;
  role: AnalystRole;
  trust_score_band: 'A' | 'B' | 'C' | 'D';
  iat: number;
  exp: number;
  jti: string;
}

export interface JwtRefreshPayload {
  sub: string;
  jti: string;
  iat: number;
  exp: number;
}
