import { BINDING_BASE_URL, forwardedHeaders } from "./api";

/** `/img/<key>` is served by the API over the binding (ADR 0008, KIT-012). */
export const isImagePath = (path: string) => path.startsWith("/img/");

export function forwardImage(request: Request, api: Fetcher): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  return api.fetch(`${BINDING_BASE_URL}${pathname}${search}`, { headers: forwardedHeaders(request) });
}
