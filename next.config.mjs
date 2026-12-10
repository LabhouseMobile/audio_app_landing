/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // Turns off the /_next/image optimizer endpoint (it answers 404). The site
    // only renders a local logo, so nothing needs server-side image processing,
    // and the endpoint has had unauthenticated RCE advisories.
    unoptimized: true,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow",
          },
        ],
      },
    ];
  },
  // Webpack and turbopack configuration (for react-pdf compatibility)
  turbopack: {},
  webpack: (config) => {
    config.resolve.alias.canvas = false;
    config.resolve.alias.encoding = false;
    return config;
  },
};

export default nextConfig;
