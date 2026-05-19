/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  experimental: {},
  transpilePackages: ['graphology-shortest-path'],
}

export default nextConfig
