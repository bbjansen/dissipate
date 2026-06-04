import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from '@fastify/helmet';
import cookie from '@fastify/cookie';
import { AppModule } from './app.module';

/**
 * Localhost-style origins are tolerated in non-production so devs can hit the
 * API from a Vite dev server, the extension test harness, or curl, without
 * having to maintain a per-developer allowlist.
 */
const LOCALHOST_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/;

/**
 * Chrome / Edge / Firefox extension origins. In dev, allow any extension ID
 * so unpacked development builds work without a per-developer config. Prod
 * still requires the extension origin to be added to CORS_ALLOWED_ORIGINS
 * explicitly so we don't trust arbitrary extensions in production.
 */
const EXTENSION_ORIGIN_PATTERN =
  /^(chrome-extension|moz-extension|safari-web-extension):\/\/[a-z0-9-]+$/i;

function buildCorsOriginCheck(allowlist: readonly string[], allowLocalhost: boolean) {
  const allowed = new Set(allowlist);
  // E §6.3 / Nest 11 + Fastify 5: @fastify/cors's OriginCallback narrowed the
  // second arg from `allow?: boolean` to `origin: boolean | string | RegExp |
  // arrays`. Pass `boolean` explicitly (not optional) to satisfy the strict
  // signature.
  return (
    origin: string | undefined,
    callback: (err: Error | null, origin: boolean) => void
  ): void => {
    // Same-origin / curl / server-to-server requests have no Origin header — let them through.
    if (!origin) {
      callback(null, true);
      return;
    }
    if (allowed.has(origin)) {
      callback(null, true);
      return;
    }
    if (allowLocalhost && LOCALHOST_ORIGIN_PATTERN.test(origin)) {
      callback(null, true);
      return;
    }
    if (allowLocalhost && EXTENSION_ORIGIN_PATTERN.test(origin)) {
      callback(null, true);
      return;
    }
    callback(new Error(`CORS: origin not allowed: ${origin}`), false);
  };
}

async function bootstrap() {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ bodyLimit: parseInt(process.env['MAX_BODY_SIZE_BYTES'] ?? '1048576') })
  );
  app.enableVersioning({ type: VersioningType.URI });

  const configService = app.get(ConfigService);
  const nodeEnv = configService.get<string>('NODE_ENV') ?? 'development';
  const isProd = nodeEnv === 'production';
  const allowlist = (configService.get<string[]>('CORS_ALLOWED_ORIGINS') ?? []) as string[];
  const cookieSecret = configService.get<string>('COOKIE_SECRET');
  if (!cookieSecret) {
    // Defensive — the zod schema already enforces this, but never trust transitive validation.
    throw new Error('COOKIE_SECRET is required to start the API');
  }

  // Security headers first. CSP defaults to enforced; relaxed to report-only off-prod so the
  // browser doesn't block legitimate dev tooling (Vite HMR, sourcemaps, etc).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- @fastify/helmet plugin type signature mismatches Fastify v5 register(); out of D1 scope.
  await app.register(helmet as any, {
    contentSecurityPolicy: isProd ? undefined : { reportOnly: true },
    crossOriginEmbedderPolicy: false, // Avoid breaking embedded analytics widgets.
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- @fastify/cookie plugin type signature mismatches Fastify v5 register(); out of D1 scope.
  await app.register(cookie as any, {
    secret: cookieSecret,
    parseOptions: {},
  });

  app.enableCors({
    origin: buildCorsOriginCheck(allowlist, !isProd),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Api-Key', 'X-Collector-Id'],
    maxAge: 600,
  });

  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Dissipate API')
    .setDescription('CIB Detection Platform API')
    .setVersion('1.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', name: 'x-api-key', in: 'header' }, 'api-key')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  await app.listen(3000, '0.0.0.0');
}
bootstrap();
