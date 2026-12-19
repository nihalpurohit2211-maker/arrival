export default {
  devIndicators: false,
  experimental: { cpus: 2 },
  webpack(config) {
    config.externals.push(/^node:sqlite$/)
    return config
  },
}
