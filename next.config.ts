import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
    ],
  },
  async rewrites() {
    return [
      // Extensionless URL for the email-signature logo → serves the PNG in /public
      {
        source: '/logo-manish',
        destination: '/logo-manish.png',
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/divorce',
        destination: '/family-law',
        permanent: true,
      },
      {
        source: '/divorce/:path*',
        destination: '/family-law/:path*',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
