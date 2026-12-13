import { proxyPortal } from "@/lib/portal-proxy";

type Context = { params: Promise<{ path: string[] }> };

async function handle(request: Request, context: Context) {
  const { path } = await context.params;
  return proxyPortal(request, `${path.join("/")}/`);
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
