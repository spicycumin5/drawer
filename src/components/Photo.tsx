"use client";
import { createContext, useContext, useEffect, useState } from "react";
import type { Picture } from "@/lib/types";

/** Turns a picture into its image data, fetching it from the account when needed. */
export const PictureSource = createContext<(p: Picture) => Promise<Blob>>(async (p) => {
  if (p instanceof Blob) return p;
  throw new Error("No picture source");
});

/** Shows a private picture. Its shape is passed to CSS as --r (width over height). */
export function Photo({ picture, alt }: { picture: Picture; alt: string }) {
  const load = useContext(PictureSource);
  const [url, setUrl] = useState("");
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let made = "";
    let left = false;
    load(picture).then(
      (blob) => {
        if (left) return;
        made = URL.createObjectURL(blob);
        setMissing(false);
        setUrl(made);
      },
      () => { if (!left) setMissing(true); },
    );
    return () => {
      left = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [picture, load]);
  if (missing) return <span className="no-picture">Picture didn&rsquo;t load</span>;
  if (!url) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a local blob, nothing for next/image to optimize
    <img
      src={url} alt={alt} draggable={false}
      onLoad={(e) => {
        const { naturalWidth: w, naturalHeight: h, style } = e.currentTarget;
        style.setProperty("--r", String(w / h));
      }}
    />
  );
}
