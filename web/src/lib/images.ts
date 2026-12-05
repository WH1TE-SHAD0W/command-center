import { BINDING_BASE_URL, forwardedHeaders } from "./api";

/** `/img/<key>` is served by the API over the binding (ADR 0008, KIT-012). */
export const isImagePath = (path: string) => path.startsWith("/img/");

/** The URL of a recipe photo at one width, through the API's `/img` route (KIT-012). */
export const photoUrl = (key: string, width: number) =>
  `/img/${key.split("/").map(encodeURIComponent).join("/")}?w=${width}`;

/** The responsive copies of a recipe photo, and the size the photo is shown at (KIT-012). */
export const photoSrcset = (key: string) =>
  [320, 640, 960].map((width) => `${photoUrl(key, width)} ${width}w`).join(", ");
export const PHOTO_SIZES = "(max-width: 820px) 80vw, 260px";

export function forwardImage(request: Request, api: Fetcher): Promise<Response> {
  const { pathname, search } = new URL(request.url);
  return api.fetch(`${BINDING_BASE_URL}${pathname}${search}`, { headers: forwardedHeaders(request) });
}
