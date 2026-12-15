import type { NextConfig } from "next";

/*
 * Product photos are served from Supabase Storage through Next.js image optimisation.
 * Only the project's own public bucket is allowed. Local development uses a Supabase on
 * 127.0.0.1, which the optimiser refuses unless local addresses are allowed: that switch is
 * turned on only when the configured Supabase itself is local.
 */
function supabaseImages(): NonNullable<NextConfig["images"]> {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!raw) return {};
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return {};
  }
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  return {
    remotePatterns: [
      {
        protocol: url.protocol === "http:" ? "http" : "https",
        hostname: url.hostname,
        port: url.port,
        pathname: "/storage/v1/object/public/product-media/**",
      },
    ],
    ...(local ? { dangerouslyAllowLocalIP: true } : {}),
  };
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: supabaseImages(),
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
