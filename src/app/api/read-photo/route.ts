import { hasAccounts } from "@/lib/accounts";
import { ClaudeProblem, nameWithClaude } from "@/lib/vision/claude";

const MAX_BYTES = 8_000_000;

/** Only this app, open on this PC, may use the owner's Claude plan. Other sites and devices are refused. */
function isOwn(request: Request) {
  const host = (request.headers.get("host") ?? "").replace(/:\d+$/, "");
  return ["localhost", "127.0.0.1", "[::1]"].includes(host) && request.headers.get("sec-fetch-site") === "same-origin";
}

export async function POST(request: Request) {
  // With accounts on, the app has other users, and a personal plan can't be used for them.
  if (hasAccounts || !isOwn(request)) return Response.json({ problem: "failed" }, { status: 403 });
  const type = request.headers.get("content-type") ?? "";
  if (!/^image\/(jpeg|png|webp)$/.test(type)) return Response.json({ problem: "failed" }, { status: 415 });
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return Response.json({ problem: "failed" }, { status: 413 });
  const image = Buffer.from(await request.arrayBuffer());
  if (!image.length || image.length > MAX_BYTES) return Response.json({ problem: "failed" }, { status: 413 });
  try {
    return Response.json({ pieces: await nameWithClaude(image, type, request.signal) });
  } catch (e) {
    const problem = e instanceof ClaudeProblem ? e.problem : "failed";
    console.error("Claude couldn't read a photo:", problem, e instanceof Error ? e.message : e);
    return Response.json({ problem }, { status: 502 });
  }
}
