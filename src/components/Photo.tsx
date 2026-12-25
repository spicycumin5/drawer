"use client";
import { useEffect, useState } from "react";

/** Shows a picture held in the browser. Its shape is passed to CSS as --r (width over height). */
export function Photo({ blob, alt }: { blob: Blob; alt: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const next = URL.createObjectURL(blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- object URLs must be created and freed together
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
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
