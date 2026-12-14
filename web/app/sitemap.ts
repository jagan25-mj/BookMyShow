import type { MetadataRoute } from "next";
import { sitemapEntries } from "@/lib/queries";
import { SITE } from "@/lib/site";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const fixed: MetadataRoute.Sitemap = [
    { url: `${SITE.url}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${SITE.url}/movies`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    { url: `${SITE.url}/events`, lastModified: now, changeFrequency: "daily", priority: 0.9 },
    ...["contact", "refunds", "terms", "privacy"].map((p) => ({ url: `${SITE.url}/${p}`, changeFrequency: "yearly" as const, priority: 0.2 })),
  ];
  try {
    const { movies, events } = await sitemapEntries();
    return [
      ...fixed,
      ...movies.map((m) => ({ url: `${SITE.url}/movies/${m.slug}`, lastModified: now, changeFrequency: "daily" as const, priority: 0.8 })),
      ...events.map((e) => ({ url: `${SITE.url}/events/${e.slug}`, lastModified: now, changeFrequency: "daily" as const, priority: 0.8 })),
    ];
  } catch (err) {
    console.error("sitemap: database unavailable", err);
    return fixed;
  }
}
