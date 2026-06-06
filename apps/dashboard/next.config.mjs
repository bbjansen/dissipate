import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // Explicit monorepo root for file-tracing. Without this, Next 15 detects
  // multiple pnpm-lock.yaml files (root + any active worktrees) and emits a
  // workspace-root warning. Anchor tracing at the monorepo root.
  outputFileTracingRoot: path.join(__dirname, '../..'),
  experimental: {},
  transpilePackages: [
    'graphology-shortest-path',
    'react-grid-layout',
    'dockview-react',
    'dockview-core',
    'lucide-react',
  ],
};

export default nextConfig;
