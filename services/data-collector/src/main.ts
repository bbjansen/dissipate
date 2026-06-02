import { Command } from 'commander';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { loadConfig } from './config/config.js';
import { Collector } from './collector.js';
import { GraphSyncConsumer } from './graph-sync-consumer.js';
import { generateHmacKey, importHmacKey } from './pipeline/pseudonymizer.js';
import { logger } from './logger.js';

const program = new Command();

program
  .name('data-collector')
  .description('Playwright-based X/Twitter data collector for Dissipate')
  .version('0.1.0');

program
  .command('collect')
  .description('Run a single collection pass and exit')
  .option(
    '-s, --strategies <strategies>',
    'Comma-separated strategy names to run (search,userTimeline,homeFeed,threadExpansion)',
  )
  .option('-c, --config <path>', 'Path to config.yaml', 'config.yaml')
  .option('-d, --data-dir <path>', 'Path to data directory', 'data')
  .action(async (opts: { strategies?: string; config: string; dataDir: string }) => {
    const config = loadConfig(opts.config);
    const collector = new Collector(config);
    const filter = opts.strategies
      ? opts.strategies.split(',').map((s: string) => s.trim())
      : undefined;

    const stats = await collector.collect(filter, opts.dataDir);
    logger.info({ stats }, 'collection complete');
    process.exit(0);
  });

program
  .command('daemon')
  .description('Run continuously, rotating through strategies')
  .option('-c, --config <path>', 'Path to config.yaml', 'config.yaml')
  .option('-d, --data-dir <path>', 'Path to data directory', 'data')
  .action(async (opts: { config: string; dataDir: string }) => {
    const config = loadConfig(opts.config);
    const collector = new Collector(config);
    await collector.daemon(opts.dataDir);
  });

program
  .command('graph-sync')
  .description('Consume graph sync jobs from RabbitMQ and crawl follower/following lists')
  .option('-c, --config <path>', 'Path to config.yaml', 'config.yaml')
  .option('-d, --data-dir <path>', 'Path to data directory', 'data')
  .option('-p, --profile <name>', 'Profile name to use for browsing')
  .action(async (opts: { config: string; dataDir: string; profile?: string }) => {
    const config = loadConfig(opts.config);

    // Select profile
    const profileName = opts.profile ?? config.profiles[0]?.name;
    const profile = config.profiles.find((p) => p.name === profileName);
    if (!profile) {
      logger.error({ profileName }, 'profile not found');
      process.exit(1);
    }

    // Load or generate HMAC key
    const keyPath = join(opts.dataDir, 'hmac-key.bin');
    let hmacKey: Buffer;
    if (existsSync(keyPath)) {
      hmacKey = importHmacKey(Buffer.from(readFileSync(keyPath)));
      logger.info('loaded existing HMAC key');
    } else {
      hmacKey = generateHmacKey();
      mkdirSync(dirname(keyPath), { recursive: true });
      writeFileSync(keyPath, hmacKey);
      logger.info('generated new HMAC key');
    }

    // Per-service credentials: prefer the dedicated RABBITMQ_DATA_COLLECTOR_*
    // env vars, fall back to the legacy RABBITMQ_URL only during the migration
    // window. See docs/security/RABBITMQ-USER-MIGRATION.md.
    const dcUrl = process.env['RABBITMQ_DATA_COLLECTOR_URL'];
    const dcUser = process.env['RABBITMQ_DATA_COLLECTOR_USER'];
    const dcPass = process.env['RABBITMQ_DATA_COLLECTOR_PASSWORD'];
    const rabbitHost = process.env['RABBITMQ_HOST'] ?? 'rabbitmq';
    const rabbitPort = process.env['RABBITMQ_PORT'] ?? '5672';
    const rabbitVhost = process.env['RABBITMQ_VHOST'] ?? 'dissipate';
    let amqpUrl: string;
    if (dcUrl) {
      amqpUrl = dcUrl;
    } else if (dcUser && dcPass) {
      amqpUrl =
        `amqp://${encodeURIComponent(dcUser)}:${encodeURIComponent(dcPass)}` +
        `@${rabbitHost}:${rabbitPort}/${encodeURIComponent(rabbitVhost)}`;
    } else {
      amqpUrl =
        process.env['RABBITMQ_URL'] ??
        'amqp://dissipate_dev:dissipate_dev@localhost:5672/dissipate';
    }
    const apiBaseUrl = config.api.baseUrl;
    const collectorHash = profile.collectorHash ?? config.api.collectorHash;

    const consumer = new GraphSyncConsumer({
      amqpUrl,
      apiBaseUrl,
      collectorHash,
      profile,
      timing: config.timing,
      hmacKey,
    });

    // Graceful shutdown
    const shutdown = async () => {
      logger.info('shutting down');
      await consumer.stop();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

    await consumer.start();
    logger.info({ profile: profile.name }, 'graph-sync consumer started');
  });

program.parse();
