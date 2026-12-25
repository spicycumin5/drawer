import { isPinImage, pinSizes } from "@/lib/pasted";

const MAX_BYTES = 15_000_000;

/**
 * Fetches one picture from Pinterest's image host, which doesn't let pages load it directly.
 * Only that host is allowed and redirects are refused, so this can't be used to reach anything else.
 */
export async function GET(request: Request) {
  const url = new URL(request.url).searchParams.get("url") ?? "";
  if (!isPinImage(url)) return new Response("Only Pinterest images are supported.", { status: 400 });

  for (const address of pinSizes(url)) {
    try {
      const res = await fetch(address, { redirect: "error", signal: AbortSignal.timeout(10_000) });
      const type = res.headers.get("content-type") ?? "";
      if (!res.ok || !/^image\/(jpeg|png|webp|gif)$/.test(type)) continue;
      if (Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) continue;
      const body = await res.arrayBuffer();
      if (body.byteLength > MAX_BYTES) continue;
      return new Response(body, {
        headers: { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600" },
      });
    } catch {
      // Try the next size.
    }
  }
  return new Response("That picture couldn't be loaded.", { status: 502 });
}
