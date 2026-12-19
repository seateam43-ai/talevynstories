import type { ExtendedPost, Post } from "./types";

const namedEntities: Record<string, string> = {
  amp: "&",
  apos: "'",
  gt: ">",
  hellip: "...",
  ldquo: '"',
  lsquo: "'",
  lt: "<",
  mdash: "-",
  nbsp: " ",
  ndash: "-",
  quot: '"',
  rdquo: '"',
  rsquo: "'",
};

export function decodeHtmlEntities(value = "") {
  let decoded = value;

  for (let index = 0; index < 3; index += 1) {
    const next = decoded.replace(
      /&(#(?:x[0-9a-fA-F]+|\d+)|[a-zA-Z]+);/g,
      (match, entity: string) => {
        if (entity[0] === "#") {
          const codePoint =
            entity[1]?.toLowerCase() === "x"
              ? Number.parseInt(entity.slice(2), 16)
              : Number.parseInt(entity.slice(1), 10);

          return Number.isFinite(codePoint)
            ? String.fromCodePoint(codePoint)
            : match;
        }

        return namedEntities[entity] ?? match;
      },
    );

    if (next === decoded) break;
    decoded = next;
  }

  return decoded;
}

export function stripHtml(value = "") {
  return decodeHtmlEntities(value.replace(/(<([^>]+)>)/gi, "").trim());
}

export function formatPostDate(value: string) {
  return new Date(value).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

export function replaceWpMediaUrl(
  value: string,
  currentSiteUrl: string,
  wordpressUrl?: string,
) {
  if (!value || !wordpressUrl) return value;
  const cleanWpUrl = wordpressUrl.replace(/\/+$/, "");
  return value.replace(
    new RegExp(`${cleanWpUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/wp-content/`, "g"),
    `${currentSiteUrl}/images/`,
  );
}

export function getPostUrl(post: Post | ExtendedPost) {
  if (post.type === "truyen") {
    return `/truyen/${post.slug}`;
  }
  return `/${post.slug}`;
}

export function getPaginatedPostSlice<T extends Post>(
  post: T,
  pageParam?: string,
): T | null {
  if (!pageParam || !/^\d+$/.test(pageParam)) return null;
  const pageNum = Number.parseInt(pageParam, 10);
  if (pageNum < 1) return null;

  const parts = (post.content?.rendered || "").split(/<!--nextpage-->/i);
  if (pageNum > 1 && parts.length > 1 && pageNum > parts.length) {
    return null;
  }

  if (parts.length > 1 && pageNum <= parts.length) {
    return {
      ...post,
      content: {
        ...post.content,
        rendered: parts[pageNum - 1],
      },
    };
  }

  return post;
}

export function getPostImage(
  post: Post | ExtendedPost,
  currentSiteUrl: string,
  wordpressUrl?: string,
) {
  const extended = post as ExtendedPost;
  const raw =
    extended.yoast_head_json?.thumbnail_url ||
    extended.yoast_head_json?.og_image?.[0]?.url ||
    post._embedded?.["wp:featuredmedia"]?.[0]?.source_url ||
    "";

  return replaceWpMediaUrl(raw, currentSiteUrl, wordpressUrl);
}
