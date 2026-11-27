import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const IMAGE = /\.(jpe?g|png)$/i;

/**
 * Finds `screenshots/<slug>/*.{jpg,jpeg,png}` for each game under
 * the first root that has a `screenshots` folder, as absolute URLs
 * on `publicUrl`. Scanned once: the static file routes are also
 * fixed at startup.
 */
export function findScreenshots(
  roots: readonly (string | undefined)[],
  slugs: readonly string[],
  publicUrl: string,
): Map<string, string[]> {
  const root = roots.find(
    (r) => r !== undefined && existsSync(join(r, 'screenshots')),
  );
  const base = publicUrl.replace(/\/+$/, '');
  const found = new Map<string, string[]>();
  for (const slug of slugs) {
    const dir = root && join(root, 'screenshots', slug);
    const files =
      dir && existsSync(dir)
        ? readdirSync(dir)
            .filter((f) => IMAGE.test(f))
            .sort()
        : [];
    found.set(
      slug,
      files.map(
        (f) =>
          `${base}/screenshots/${slug}/${encodeURIComponent(f)}`,
      ),
    );
  }
  return found;
}
