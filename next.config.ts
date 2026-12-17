import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactCompiler: true,
  // Lets another laptop on the same Wi-Fi open the dev server by its IP address
  // (for example http://192.168.0.105:3001) without Next blocking its requests.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.*.*.*"],
};

export default nextConfig;