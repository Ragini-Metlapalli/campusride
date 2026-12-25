import type { NextConfig } from "next";

// New projects start with "cacheComponents" switched on. It is left off here on purpose: every page
// is personal and has to be up to date, so there is nothing to keep, and pages stay simpler.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" },
    },
  },

  // "next dev" would otherwise write its own AGENTS.md. This project's instructions are in CLAUDE.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
