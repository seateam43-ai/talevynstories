import type { ExtendedPost, Category, Author } from "@/lib/types";
import { WORDPRESS_URL } from "astro:env/server";

const baseUrl = (WORDPRESS_URL || "").replace(/\/+$/, "");

type PostEndpoint = "truyen" | "posts";

let resolvedEndpointPromise: Promise<PostEndpoint> | null = null;

async function fetchJson<T>(url: string): Promise<{ ok: boolean; data: T | null; headers: Headers }> {
  const response = await fetch(url);
  if (!response.ok) {
    return { ok: false, data: null, headers: response.headers };
  }
  const data = (await response.json()) as T;
  return { ok: true, data, headers: response.headers };
}

/**
 * Prefer custom post type `truyen` when the WordPress backend exposes it with items;
 * otherwise fall back to standard `posts`.
 */
export async function resolvePostEndpoint(): Promise<PostEndpoint> {
  if (!baseUrl) return "posts";
  if (!resolvedEndpointPromise) {
    resolvedEndpointPromise = (async () => {
      try {
        const { ok, data } = await fetchJson<ExtendedPost[]>(
          `${baseUrl}/wp-json/wp/v2/truyen?per_page=1`,
        );
        if (ok && Array.isArray(data) && data.length > 0) {
          return "truyen";
        }
      } catch {
        // Fall through to standard WordPress posts endpoint
      }
      return "posts";
    })();
  }
  return resolvedEndpointPromise;
}

export async function getAllPosts(
  pageNumber: number = 1,
  perPage: number = 10,
  searchTerm: string = "",
  categories: number = 0,
  embed: boolean = true,
  fields?: string[],
): Promise<{ posts: ExtendedPost[]; totalPages: number }> {
  if (!baseUrl) {
    console.error("Critical Error: WORDPRESS_URL is missing!");
    return { posts: [], totalPages: 1 };
  }

  const endpoint = await resolvePostEndpoint();
  const params = new URLSearchParams({
    per_page: perPage.toString(),
    page: pageNumber.toString(),
  });

  if (embed) {
    params.set("_embed", "true");
  }
  if (fields && fields.length > 0) {
    params.set("_fields", fields.join(","));
  }
  if (searchTerm) {
    params.set("search", searchTerm);
  }
  if (categories !== 0) {
    params.set(endpoint === "truyen" ? "the_loai" : "categories", categories.toString());
  }

  const { ok, data, headers } = await fetchJson<ExtendedPost[]>(
    `${baseUrl}/wp-json/wp/v2/${endpoint}?${params.toString()}`,
  );
  if (!ok || !Array.isArray(data)) {
    return { posts: [], totalPages: 1 };
  }

  const totalPages = parseInt(headers.get("X-WP-TotalPages") ?? "1", 10) || 1;
  return { posts: data, totalPages };
}

export async function getPostBySlug(
  slug: string,
  preferredType?: "posts" | "truyen" | "chuong",
): Promise<ExtendedPost | null> {
  if (!baseUrl || !slug) return null;
  const cleanSlug = slug.replace(/^\/+|\/+$/g, "");
  if (!cleanSlug) return null;

  const order: Array<"posts" | "truyen" | "chuong"> = preferredType
    ? [preferredType, ...(preferredType === "truyen" ? (["posts"] as const) : (["truyen"] as const))]
    : (await resolvePostEndpoint()) === "truyen"
      ? ["truyen", "posts"]
      : ["posts", "truyen"];

  for (const endpoint of order) {
    const { ok, data } = await fetchJson<ExtendedPost[]>(
      `${baseUrl}/wp-json/wp/v2/${endpoint}?slug=${encodeURIComponent(cleanSlug)}&_embed=true`,
    );
    if (ok && Array.isArray(data) && data.length > 0) {
      return data[0];
    }
  }

  return null;
}

export async function getChapterByPath(
  storySlug: string,
  chapterSlug: string,
): Promise<ExtendedPost | null> {
  if (!baseUrl || !storySlug || !chapterSlug) return null;

  const candidates = [`${storySlug}-${chapterSlug}`, chapterSlug];
  for (const slug of candidates) {
    const { ok, data } = await fetchJson<ExtendedPost[]>(
      `${baseUrl}/wp-json/wp/v2/chuong?slug=${encodeURIComponent(slug)}&_embed=true`,
    );
    if (ok && Array.isArray(data) && data.length > 0) {
      return data[0];
    }
  }

  return null;
}

export async function getAuthorById(id?: number): Promise<Author | null> {
  if (!baseUrl || !id) return null;
  const { ok, data } = await fetchJson<Author>(`${baseUrl}/wp-json/wp/v2/users/${id}`);
  return ok ? data : null;
}

export async function getCategoriesByIds(
  ids?: number[],
  useTheLoai: boolean = false,
): Promise<Category[]> {
  if (!baseUrl || !ids || ids.length === 0) return [];
  const taxonomy = useTheLoai ? "the_loai" : "categories";
  const { ok, data } = await fetchJson<Category[]>(
    `${baseUrl}/wp-json/wp/v2/${taxonomy}?include=${ids.join(",")}`,
  );
  return ok && Array.isArray(data) ? data : [];
}

export async function getCategories(): Promise<Category[]> {
  if (!baseUrl) return [];
  const endpoint = await resolvePostEndpoint();
  if (endpoint === "truyen") {
    const { ok, data } = await fetchJson<Category[]>(
      `${baseUrl}/wp-json/wp/v2/the_loai?per_page=20&orderby=count&order=desc`,
    );
    if (ok && Array.isArray(data) && data.length > 0) {
      return data;
    }
  }
  const { ok, data } = await fetchJson<Category[]>(`${baseUrl}/wp-json/wp/v2/categories`);
  return ok && Array.isArray(data) ? data : [];
}
