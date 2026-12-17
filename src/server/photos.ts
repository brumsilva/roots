import "server-only";
import { readdir } from "node:fs/promises";
import path from "node:path";

/** The shop's product photos in public/photos (PainelProduto "Change photo"; no uploads yet). */
export async function shopPhotos(): Promise<string[]> {
  const files = await readdir(path.join(process.cwd(), "public", "photos")).catch(() => []);
  return files.filter((file) => /\.(jpe?g|png|webp)$/i.test(file)).map((file) => `/photos/${file}`);
}
