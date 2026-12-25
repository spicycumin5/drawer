import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/pin-image/route";
import { findImageUrl, isPinImage, pinSizes } from "./pasted";

describe("findImageUrl", () => {
  it("finds the picture in copied page content", () => {
    const html = `<a href="https://x.com"><img data-src="no" alt="a" src="https://i.pinimg.com/236x/a.jpg?a=1&amp;b=2"></a>`;
    expect(findImageUrl(html, "")).toBe("https://i.pinimg.com/236x/a.jpg?a=1&b=2");
  });
  it("accepts a copied link and ignores ordinary text or local files", () => {
    expect(findImageUrl("", " https://a.com/b.jpg \n")).toBe("https://a.com/b.jpg");
    expect(findImageUrl("", "blue jeans")).toBeNull();
    expect(findImageUrl('<img src="file:///C:/a.jpg">', "")).toBeNull();
  });
});

describe("Pinterest images", () => {
  it("asks for a bigger size of small thumbnails only", () => {
    expect(pinSizes("https://i.pinimg.com/236x/00/a.jpg")[0]).toBe("https://i.pinimg.com/736x/00/a.jpg");
    expect(pinSizes("https://i.pinimg.com/1200x/00/a.jpg")).toHaveLength(1);
    expect(pinSizes("https://i.pinimg.com/originals/00/a.jpg")).toHaveLength(1);
  });
  it("refuses every other address", async () => {
    for (const url of [
      "http://i.pinimg.com/a.jpg", "https://i.pinimg.com.evil.com/a.jpg", "https://i.pinimg.com@evil.com/a.jpg",
      "https://i.pinimg.com:8080/a.jpg", "http://localhost:3000/", "http://169.254.169.254/", "",
    ]) {
      expect(isPinImage(url)).toBe(false);
      const res = await GET(new Request(`http://localhost/api/pin-image?url=${encodeURIComponent(url)}`));
      expect(res.status).toBe(400);
    }
  });
});
