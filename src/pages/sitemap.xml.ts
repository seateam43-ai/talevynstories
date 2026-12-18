import type { APIRoute } from 'astro';
import { getAllPosts } from '../lib/queries';
import { getPostUrl } from '../lib/media';

export const GET: APIRoute = async ({ request, site }) => {
  const currentSiteUrl = site?.origin || new URL(request.url).origin;

  const mainUrls = [
    {
      url: `${currentSiteUrl}`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 1,
    },
    {
      url: `${currentSiteUrl}/about`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${currentSiteUrl}/contact`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    {
      url: `${currentSiteUrl}/posts`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.5,
    },
  ];

  const postUrls = [];
  const perPage = 100;
  const maxPages = 10;
  const sitemapFields = ['slug', 'modified', 'type'];

  const firstBatch = await getAllPosts(1, perPage, '', 0, false, sitemapFields);
  if (firstBatch.posts.length > 0) {
    postUrls.push(
      ...firstBatch.posts.map((post) => ({
        url: `${currentSiteUrl}${getPostUrl(post)}`,
        lastModified: new Date(post.modified),
        changeFrequency: "weekly",
        priority: 0.5,
      })),
    );

    const lastPage = Math.min(firstBatch.totalPages, maxPages);
    if (lastPage > 1) {
      const remaining = await Promise.all(
        Array.from({ length: lastPage - 1 }, (_, i) =>
          getAllPosts(i + 2, perPage, '', 0, false, sitemapFields),
        ),
      );
      for (const batch of remaining) {
        if (!batch.posts || batch.posts.length === 0) continue;
        postUrls.push(
          ...batch.posts.map((post) => ({
            url: `${currentSiteUrl}${getPostUrl(post)}`,
            lastModified: new Date(post.modified),
            changeFrequency: "weekly",
            priority: 0.5,
          })),
        );
      }
    }
  }

  const allUrls = [...mainUrls, ...postUrls];

  const sitemap = `
    <?xml version="1.0" encoding="UTF-8"?>
    <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
      ${allUrls
        .map(
          (item) => `
        <url>
          <loc>${item.url}</loc>
          <lastmod>${item.lastModified.toISOString()}</lastmod>
          <changefreq>${item.changeFrequency}</changefreq>
          <priority>${item.priority}</priority>
        </url>
      `
        )
        .join('')}
    </urlset>
  `.trim();

  return new Response(sitemap, {
    headers: {
      'Content-Type': 'application/xml',
      'Cache-Control': 'public, max-age=3600'
    },
  });
};
