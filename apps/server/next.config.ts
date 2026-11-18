import type { NextConfig } from "next";

const config: NextConfig = {
  serverExternalPackages: ["argon2", "loro-crdt", "pg"],
  webpack: (config) => {
    config.resolve.extensionAlias = {
      ...config.resolve.extensionAlias,
      ".js": [".ts", ".js"],
    };
    return config;
  },
};

export default config;
