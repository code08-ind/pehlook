import type { NextConfig } from 'next';

const config: NextConfig = {
  // Plain files, served by Cloudflare (wrangler.jsonc). Pages ask Supabase from the browser.
  output: 'export',
  // Needed because English and Hindi have separate layouts.
  experimental: { globalNotFound: true },
  // Workspace packages ship TypeScript source.
  transpilePackages: ['@pehlook/shared', '@pehlook/tokens'],
};

export default config;
