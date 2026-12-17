import { proxyPortal } from "@/lib/portal-proxy";

type Context = { params: Promise<{ path: string[] }> };

const SEGMENT_PATTERN = /^[a-zA-Z0-9._-]+$/;

function validSegments(segments: string[]): boolean {
  if (!segments.length) return false;
  return segments.every(
    (segment) =>
      segment.length > 0 &&
      segment !== "." &&
      segment !== ".." &&
      SEGMENT_PATTERN.test(segment),
  );
}

async function handle(request: Request, context: Context) {
  const { path } = await context.params;
  // Re-validate the decoded route segments here as well: the catch-all
  // parameter has already been decoded by Next, so encoded traversal that
  // slipped through as `%2e%2e` must be refused before it reaches the proxy.
  if (!validSegments(path)) {
    return Response.json({ status: "error", detail: "Not found." }, { status: 404 });
  }
  return proxyPortal(request, `${path.join("/")}/`);
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
