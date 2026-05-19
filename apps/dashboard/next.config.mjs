/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  experimental: {},
  transpilePackages: ['graphology-shortest-path', 'react-grid-layout', 'dockview-react', 'dockview-core'],
}

export default nextConfig
