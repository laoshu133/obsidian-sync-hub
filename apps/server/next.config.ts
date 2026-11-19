import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["argon2", "loro-crdt", "pg"],
  async redirects() {
    return [
      { source: "/setup", destination: "/register", permanent: false },
      { source: "/vaults", destination: "/", permanent: true },
      { source: "/docs", destination: "/keys#connect-obsidian", permanent: true },
    ];
  },
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".ts", ".js"],
    };
    return config;
  },
};

export default config;
