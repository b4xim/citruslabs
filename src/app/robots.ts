import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(
    /\/+$/,
    ""
  );

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/gallery", "/terms", "/privacy", "/refund-policy", "/licence", "/contact"],
        disallow: ["/admin", "/api", "/vault", "/account", "/checkout/success"],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
