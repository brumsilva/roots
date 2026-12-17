import "server-only";
import { randomBytes } from "node:crypto";
import type { ProductBody, ProductPatch } from "@/lib/schemas";
import type { Allergen, Product } from "@/lib/types";
import { DomainError } from "./api-errors";
import { type Db, pool, query, queryOne, withTransaction } from "./db";
import { logStaffAction } from "./operations/team-log";

// Menu products (design handoff phase 6). Customers read; managers and owners edit (04-regras-e-api.md).

type Row = {
  id: string;
  slug: string;
  name: string;
  summary: string | null;
  description: string;
  price_cents: number;
  program_id: string | null;
  image_url: string | null;
  photo_alt: string | null;
  on_menu: boolean;
  sold_out: boolean;
  allergens: Allergen[];
  updated_at: string;
  updated_by: string | null;
};

const SELECT = `
  SELECT p.id, p.slug, p.name, p.summary, p.description, p.price_cents, p.program_id, p.image_url, p.photo_alt,
         p.on_menu, p.sold_out, p.updated_at,
         NULLIF(split_part(COALESCE(s.name, ''), ' ', 1), '') AS updated_by,
         COALESCE((SELECT array_agg(a.allergen ORDER BY a.allergen) FROM product_allergens a WHERE a.product_id = p.id), '{}') AS allergens
    FROM products p
    LEFT JOIN staff s ON s.id = p.updated_by`;

const toProduct = (row: Row): Product => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  summary: row.summary,
  description: row.description,
  priceCents: row.price_cents,
  programId: row.program_id,
  imageUrl: row.image_url,
  photoAlt: row.photo_alt,
  onMenu: row.on_menu,
  soldOut: row.sold_out,
  allergens: row.allergens,
  updatedAt: row.updated_at,
  updatedBy: row.updated_by,
});

/** What customers see: on the menu, in the café's order. Sold-out items stay, marked. */
export async function menu(db: Db = pool()): Promise<Product[]> {
  const rows = await query<Row>(`${SELECT} WHERE p.on_menu ORDER BY p.position, p.name`, [], db);
  return rows.map(toProduct);
}

/** The panel list, including what is off the menu. */
export async function allProducts(db: Db = pool()): Promise<Product[]> {
  const rows = await query<Row>(`${SELECT} ORDER BY p.on_menu DESC, p.position, p.name`, [], db);
  return rows.map(toProduct);
}

export async function productBy(field: "id" | "slug", value: string, db: Db = pool()): Promise<Product | null> {
  if (field === "id" && !/^[0-9a-f-]{36}$/i.test(value)) return null;
  const row = await queryOne<Row>(`${SELECT} WHERE p.${field} = $1`, [value], db);
  return row ? toProduct(row) : null;
}

function slugify(name: string): string {
  const base = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return base || "product";
}

async function setAllergens(db: Db, productId: string, allergens: Allergen[]) {
  await query(`DELETE FROM product_allergens WHERE product_id = $1`, [productId], db);
  if (allergens.length > 0) {
    await query(
      `INSERT INTO product_allergens (product_id, allergen) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING`,
      [productId, allergens],
      db,
    );
  }
}

async function checkProgram(db: Db, programId: string | null | undefined) {
  if (!programId) return;
  const found = await queryOne(`SELECT 1 FROM loyalty_programs WHERE id = $1 AND active`, [programId], db);
  if (!found) throw new DomainError("UNKNOWN_PROGRAM");
}

export async function createProduct(input: ProductBody, staffId: string): Promise<Product> {
  const id = await withTransaction(async (tx) => {
    await checkProgram(tx, input.programId);
    const taken = await queryOne(`SELECT 1 FROM products WHERE slug = $1`, [slugify(input.name)], tx);
    const slug = taken ? `${slugify(input.name)}-${randomBytes(3).toString("hex")}` : slugify(input.name);
    const row = await queryOne<{ id: string }>(
      `INSERT INTO products (slug, name, summary, description, price_cents, program_id, on_menu, sold_out, updated_by, position)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, (SELECT COALESCE(max(position), 0) + 1 FROM products))
       RETURNING id`,
      [
        slug,
        input.name,
        input.summary,
        input.description,
        input.priceCents,
        input.programId,
        input.onMenu,
        input.soldOut,
        staffId,
      ],
      tx,
    );
    await setAllergens(tx, row!.id, input.allergens);
    await logStaffAction({ staffId, area: "menu", action: `Added ${input.name} to the products` }, tx);
    return row!.id;
  });
  return (await productBy("id", id))!;
}

/** One line for the team log: "Marked Hot sandwich as sold out". */
function productAction(name: string, patch: ProductPatch): string {
  const keys = Object.keys(patch).filter((key) => patch[key as keyof ProductPatch] !== undefined);
  if (keys.length === 1 && keys[0] === "soldOut")
    return `Marked ${name} as ${patch.soldOut ? "sold out" : "back in stock"}`;
  if (keys.length === 1 && keys[0] === "onMenu")
    return `${patch.onMenu ? "Put" : "Took"} ${name} ${patch.onMenu ? "on" : "off"} the menu`;
  if (keys.length === 1 && keys[0] === "priceCents")
    return `Changed the price of ${name} to €${(patch.priceCents! / 100).toFixed(2)}`;
  return `Edited ${patch.name && patch.name !== name ? `${name} (now ${patch.name})` : name}`;
}

export async function updateProduct(id: string, patch: ProductPatch, staffId: string): Promise<Product> {
  await withTransaction(async (tx) => {
    const current = await queryOne<{ name: string }>(`SELECT name FROM products WHERE id = $1 FOR UPDATE`, [id], tx);
    if (!current) throw new DomainError("PRODUCT_NOT_FOUND");
    await checkProgram(tx, patch.programId);
    const columns: [string, unknown][] = [
      ["name", patch.name],
      ["summary", patch.summary],
      ["description", patch.description],
      ["price_cents", patch.priceCents],
      ["on_menu", patch.onMenu],
      ["sold_out", patch.soldOut],
    ];
    const sets = columns.filter(([, value]) => value !== undefined);
    // program_id can be set to null on purpose ("Nothing"), so it is checked with `in`.
    if ("programId" in patch && patch.programId !== undefined) sets.push(["program_id", patch.programId]);
    sets.push(["updated_by", staffId]);
    await query(
      `UPDATE products SET ${sets.map(([column], index) => `${column} = $${index + 2}`).join(", ")} WHERE id = $1`,
      [id, ...sets.map(([, value]) => value)],
      tx,
    );
    if (patch.allergens) await setAllergens(tx, id, patch.allergens);
    await logStaffAction({ staffId, area: "menu", action: productAction(current.name, patch) }, tx);
  });
  return (await productBy("id", id))!;
}
