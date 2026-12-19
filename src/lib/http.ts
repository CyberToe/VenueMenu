import { CatalogError } from "./catalog";

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export function fail(error: unknown): Response {
  if (error instanceof CatalogError) {
    return json({ error: error.message, ...error.payload }, error.status);
  }
  console.error(error);
  return json({ error: "Something went wrong." }, 500);
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const body = (await request.json().catch(() => null)) as unknown;
  if (!body || typeof body !== "object") return {};
  return body as Record<string, unknown>;
}
