/** What a paste or drop carries. Read it straight away: browsers empty it once the event ends. */
export type Pasted = { files: File[]; html: string; text: string };

export function readTransfer(data: DataTransfer | null): Pasted {
  return {
    files: [...(data?.files ?? [])].filter((f) => f.type.startsWith("image/")),
    html: data?.getData("text/html") ?? "",
    text: data?.getData("text/uri-list") || data?.getData("text/plain") || "",
  };
}

export async function readClipboard(): Promise<Pasted> {
  const out: Pasted = { files: [], html: "", text: "" };
  for (const item of await navigator.clipboard.read()) {
    for (const type of item.types) {
      const blob = await item.getType(type);
      if (type.startsWith("image/")) out.files.push(new File([blob], "pasted image", { type }));
      else if (type === "text/html") out.html = await blob.text();
      else if (type === "text/plain") out.text = await blob.text();
    }
  }
  return out;
}

/** The first picture address in copied page content, or a copied link. */
export function findImageUrl(html: string, text: string): string | null {
  const src = html.match(/<img\b[^>]*?\ssrc\s*=\s*(?:"([^"]+)"|'([^']+)')/i);
  const found = (src?.[1] ?? src?.[2])?.replaceAll("&amp;", "&");
  if (found && /^(https?:|data:image\/)/i.test(found)) return found;
  const line = text.split(/\r?\n/).find((l) => l.trim() && !l.startsWith("#"))?.trim();
  return line && /^(https?:\/\/|data:image\/)\S+$/i.test(line) ? line : null;
}

export const isPinImage = (url: string) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && u.host === "i.pinimg.com";
  } catch {
    return false;
  }
};

/** Pinterest puts the size in the address. Small thumbnails are hard to read, so try a bigger one first. */
export function pinSizes(url: string): string[] {
  const m = new URL(url).pathname.match(/^\/(\d+)x(?:\d+)?(?:_[^/]+)?\/(.+)$/);
  return m && Number(m[1]) < 736 ? [`https://i.pinimg.com/736x/${m[2]}`, url] : [url];
}

const COPY_TIP = "Right-click the picture, choose Copy image, then paste it here.";

/** Turns a paste or drop into image files, or throws a message the person can act on. */
export async function toImages({ files, html, text }: Pasted): Promise<File[]> {
  if (files.length) return files;
  const url = findImageUrl(html, text);
  if (!url) throw new Error(`There's no picture in what you pasted. ${COPY_TIP}`);
  let blob: Blob | null = null;
  try {
    const res = await fetch(isPinImage(url) ? `/api/pin-image?url=${encodeURIComponent(url)}` : url);
    if (res.ok) blob = await res.blob();
  } catch {
    // Most sites block other pages from loading their pictures; handled below.
  }
  if (!blob?.type.startsWith("image/"))
    throw new Error(`That link can't be opened as a picture. ${COPY_TIP}`);
  return [new File([blob], "pasted image", { type: blob.type })];
}
