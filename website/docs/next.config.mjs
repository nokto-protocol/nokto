import createMDX from '@next/mdx';
import { BASE_PATH } from './base-path.mjs';

const withMDX = createMDX({ extension: /\.mdx?$/ });

/** @type {import('next').NextConfig} */
export default withMDX({
  basePath: BASE_PATH,
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  pageExtensions: ['ts', 'tsx', 'md', 'mdx'],
});
