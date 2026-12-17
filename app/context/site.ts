export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://cfcarreira.com.br"
).replace(/\/+$/, "");

export function getSiteUrl(path = ""): string {
  if (!path || path === "/") return SITE_URL;
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export const SUPABASE_SANDBOX_URL = (
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://inbzbxgvpmhpogijsiki.supabase.co"
).replace(/\/+$/, "");

export const SUPABASE_SANDBOX_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
