import { Command } from 'commander';
import { loadConfig } from './config/config.js';
import { Collector } from './collector.js';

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

program.parse();
