import { IsOptional, IsString, MaxLength } from 'class-validator';

export class EnrollCollectorDto {
  /** Extension version (semver-ish), for support/telemetry. */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  extension_version?: string;

  /** Opaque client-generated device fingerprint (not PII). */
  @IsOptional()
  @IsString()
  @MaxLength(128)
  fingerprint?: string;
}
