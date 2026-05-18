// libs/common/filters/http-exception.filter.ts
import * as crypto from 'crypto';
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';

export interface ProblemDetail {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  traceCode: string;
  requestId: string;
  timestamp: string;
  debugInformation: { name: string; stack: string[] | undefined } | null;
}

@Catch()
@Injectable()
export class GlobalExceptionFilter implements ExceptionFilter {
  constructor(
    private readonly logger: Logger,
    private readonly configService: ConfigService,
  ) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<any>();
    const request = ctx.getRequest<any>();

    const requestId = (request.headers?.['x-request-id'] as string) ?? uuidv4();
    const correlationId = request.headers?.['x-correlation-id'] as string;

    let statusCode: number;
    let errorCode: string;
    let title: string;
    let detail: string;

    // Duck-type check instead of instanceof to survive multi-version monorepo installs
    const isHttp = (e: unknown): e is HttpException =>
      e != null && typeof (e as HttpException).getStatus === 'function';

    if (isHttp(exception)) {
      statusCode = exception.getStatus();
      errorCode = HttpStatus[statusCode] ?? 'HTTP_ERROR';
      title = exception.message;
      detail = exception.message;
    } else {
      statusCode = 500;
      errorCode = 'INTERNAL_SERVER_ERROR';
      title = 'Internal Server Error';
      detail = 'An unexpected error occurred';
      this.logger.error('Unhandled exception', { exception, requestId, correlationId });
    }

    const traceCode = `ERR_${Date.now()}_${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const body: ProblemDetail = {
      type: `urn:dissipate:error:${errorCode.toLowerCase().replace(/_/g, '-')}`,
      title,
      status: statusCode,
      detail,
      instance: request.url,
      traceCode,
      requestId,
      timestamp: new Date().toISOString(),
      debugInformation:
        this.configService.get('NODE_ENV') !== 'production'
          ? this.buildDebugInfo(exception)
          : null,
    };

    response
      .status(statusCode)
      .header('Content-Type', 'application/problem+json')
      .header('X-Request-ID', requestId)
      .send(body);
  }

  private buildDebugInfo(exception: unknown): { name: string; stack: string[] | undefined } | null {
    if (!(exception instanceof Error)) return null;
    return { name: exception.name, stack: exception.stack?.split('\n').slice(0, 10) };
  }
}
