import { HttpException } from '@nestjs/common';

/**
 * HTTP 423 Locked — the canonical status for "this account is
 * temporarily inaccessible due to too many failed attempts" (per RFC
 * 4918 §11.3). Nest's `HttpStatus` enum does not include 423, so we
 * use the literal.
 */
const HTTP_LOCKED = 423;

export class AccountLockedException extends HttpException {
  constructor(retryAfterSeconds: number) {
    super(
      {
        statusCode: HTTP_LOCKED,
        error: 'Locked',
        message: 'Account temporarily locked due to too many failed login attempts',
        retry_after_seconds: retryAfterSeconds,
      },
      HTTP_LOCKED
    );
  }
}
