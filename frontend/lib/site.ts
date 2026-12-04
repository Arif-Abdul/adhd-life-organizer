/** Must match `basePath` in next.config.ts (GitHub Pages project site). */
export const BASE_PATH = "/adhd-life-organizer";

/** Prefix a public asset (e.g. "/logo.png") with the app's base path. */
export function publicAsset(path: string): string {
  return `${BASE_PATH}${path.startsWith("/") ? path : `/${path}`}`;
}
