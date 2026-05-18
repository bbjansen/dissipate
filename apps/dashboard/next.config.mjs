/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  experimental: { typedRoutes: true },
  transpilePackages: ['graphology-shortest-path'],
}

export default nextConfig
