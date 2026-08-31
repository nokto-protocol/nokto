/** @type {import('next').NextConfig} */
export default {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  // Next 16 otherwise writes AGENTS.md/CLAUDE.md into this directory on every
  // dev/build run. This repo already has its own CLAUDE.md; don't shadow it.
  agentRules: false,
};
