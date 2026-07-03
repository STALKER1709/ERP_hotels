/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@erp-hotels/shared"],
  output: "standalone",
};

export default nextConfig;
