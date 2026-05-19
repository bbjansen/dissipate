/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  experimental: {},
  transpilePackages: ['graphology-shortest-path', 'react-grid-layout'],
}

export default nextConfig
