import type { NextConfig } from "next";

// New projects start with "cacheComponents" switched on. It is left off here on purpose: almost every page
// is personal and has to be up to date, so there is nothing to cache, and pages stay simpler.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },

  // "next dev" would otherwise create AGENTS.md, a file with instructions for AI coding assistants.
  // The instructions of this project are in CLAUDE.md.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Without a connection, Next.js would load the whole page again, and the browser would show its own
    // error instead. With this, the page stays as it is, and catches up when the connection is back.
    useOffline: true,
  },
};

export default nextConfig;
