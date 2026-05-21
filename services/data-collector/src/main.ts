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
    console.log('[main] Collection complete:', stats);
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
      console.error(`[graph-sync] Profile not found: ${profileName}`);
      process.exit(1);
    }

    // Load or generate HMAC key
    const keyPath = join(opts.dataDir, 'hmac-key.bin');
    let hmacKey: Buffer;
    if (existsSync(keyPath)) {
      hmacKey = importHmacKey(Buffer.from(readFileSync(keyPath)));
      console.log('[graph-sync] Loaded existing HMAC key');
    } else {
      hmacKey = generateHmacKey();
      mkdirSync(dirname(keyPath), { recursive: true });
      writeFileSync(keyPath, hmacKey);
      console.log('[graph-sync] Generated new HMAC key');
    }

    const amqpUrl =
      process.env['RABBITMQ_URL'] ??
      'amqp://dissipate_dev:dissipate_dev@localhost:5672/dissipate';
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
      console.log('[graph-sync] Shutting down...');
      await consumer.stop();
      process.exit(0);
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);

    await consumer.start();
    console.log(`[graph-sync] Consumer started with profile: ${profile.name}`);
  });

program.parse();
