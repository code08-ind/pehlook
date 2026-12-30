import type { NextConfig } from 'next';

const config: NextConfig = {
  // Plain files, served by Cloudflare (wrangler.jsonc). Pages ask Supabase from the browser.
  output: 'export',
  // Workspace packages ship TypeScript source.
  transpilePackages: ['@pehlook/shared', '@pehlook/tokens'],
};

export default config;
