"use client";

import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/brand/icons";
import { ALLERGEN_LABEL } from "@/components/customer/product-screen";
import { Button, Chip } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";
import { ALLERGENS, type Allergen, type Product, type Program } from "@/lib/types";
import type { RecipeLine } from "@/server/products";
import type { StockItem } from "@/server/operations/stock";

type Line = { itemId: string; amount: string };
type Errors = Partial<Record<"name" | "price" | "recipe", string>>;

/** design-handoff/source/PainelProduto: details, card, allergens, recipe and photo. */
export function ProductEditor({
  product,
  programs,
  stock,
  recipe,
  photos,
}: {
  product: Product | null;
  programs: Program[];
  stock: StockItem[];
  recipe: RecipeLine[];
  photos: string[];
}) {
  const router = useRouter();
  const [name, setName] = useState(product?.name ?? "");
  const [price, setPrice] = useState(product ? (product.priceCents / 100).toFixed(2) : "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [programId, setProgramId] = useState<string | null>(product?.programId ?? null);
  const [allergens, setAllergens] = useState<Allergen[]>(product?.allergens ?? []);
  const [lines, setLines] = useState<Line[]>(recipe.map((r) => ({ itemId: r.itemId, amount: r.amount })));
  const [imageUrl, setImageUrl] = useState<string | null>(product?.imageUrl ?? null);
  const [picking, setPicking] = useState(false);
  const [onMenu, setOnMenu] = useState(product?.onMenu ?? true);
  const [errors, setErrors] = useState<Errors>({});
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [failure, setFailure] = useState<string | null>(null);

  const touched = () => setState("idle");
  const level = (itemId: string) => stock.find((s) => s.id === itemId);

  const body = () => ({
    name: name.trim(),
    priceCents: Math.round(Number.parseFloat(price.replace(",", ".")) * 100),
    description: description.trim(),
    programId,
    allergens,
    imageUrl,
    photoAlt: imageUrl ? name.trim() : null,
    recipe: lines.filter((l) => l.itemId),
  });

  const save = async () => {
    const next: Errors = {};
    if (!name.trim()) next.name = "Add a name.";
    if (!(Number.parseFloat(price.replace(",", ".")) > 0)) next.price = "Enter a price, like 9.90.";
    if (lines.some((l) => l.itemId && !l.amount.trim())) next.recipe = "Say how much of each ingredient one uses.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setState("saving");
    setFailure(null);
    try {
      if (product) {
        await api<Product>(`/api/staff/products/${product.id}`, { method: "PATCH", body: body() });
        setState("saved");
        router.refresh();
      } else {
        const created = await api<Product>("/api/staff/products", {
          body: { ...body(), onMenu: true, soldOut: false },
        });
        router.replace(`/staff/products/${created.id}` as Route);
      }
    } catch (error) {
      setFailure(error instanceof ApiError && !error.retryable ? error.message : NO_ANSWER);
      setState("idle");
    }
  };

  const setMenu = async (next: boolean) => {
    if (!product) return;
    setFailure(null);
    try {
      await api(`/api/staff/products/${product.id}`, { method: "PATCH", body: { onMenu: next } });
      setOnMenu(next);
      router.refresh();
    } catch (error) {
      setFailure(error instanceof ApiError && !error.retryable ? error.message : NO_ANSWER);
    }
  };

  const unused = stock.filter((item) => !lines.some((l) => l.itemId === item.id));

  return (
    <div className="duo">
      <div style={{ flex: "3 1 440px", minWidth: "0", display: "flex", flexDirection: "column", gap: "22px" }}>
        <div className="g2">
          <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "0" }}>
            <label className="campo">
              Name
              <input
                className="inp"
                type="text"
                autoComplete="off"
                value={name}
                aria-invalid={errors.name ? true : undefined}
                onChange={(e) => {
                  setName(e.target.value);
                  setErrors((all) => ({ ...all, name: undefined }));
                  touched();
                }}
              />
            </label>
            {errors.name ? (
              <p className="err" role="alert">
                {errors.name}
              </p>
            ) : null}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: "0" }}>
            <label className="campo">
              Price
              <input
                className="inp"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={price}
                aria-invalid={errors.price ? true : undefined}
                onChange={(e) => {
                  setPrice(e.target.value);
                  setErrors((all) => ({ ...all, price: undefined }));
                  touched();
                }}
              />
            </label>
            {errors.price ? (
              <p className="err" role="alert">
                {errors.price}
              </p>
            ) : null}
          </div>
        </div>
        <label className="campo">
          Description
          <input
            className="inp"
            type="text"
            autoComplete="off"
            maxLength={500}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              touched();
            }}
          />
        </label>
        <div className="campo">
          <span>Earns a stamp on</span>
          <div className="ch">
            {programs.map((program) => (
              <Chip
                key={program.id}
                tone="neutral"
                selected={programId === program.id}
                onToggle={() => {
                  setProgramId(program.id);
                  touched();
                }}
              >
                {program.name}
              </Chip>
            ))}
            <Chip
              tone="neutral"
              selected={programId === null}
              onToggle={() => {
                setProgramId(null);
                touched();
              }}
            >
              Nothing
            </Chip>
          </div>
        </div>
        <div className="campo">
          <span>Allergens</span>
          <div className="ch">
            {ALLERGENS.map((allergen) => (
              <Chip
                key={allergen}
                tone="peach"
                selected={allergens.includes(allergen)}
                onToggle={() => {
                  setAllergens((all) =>
                    all.includes(allergen) ? all.filter((a) => a !== allergen) : [...all, allergen],
                  );
                  touched();
                }}
              >
                {ALLERGEN_LABEL[allergen]}
              </Chip>
            ))}
          </div>
          <p className="sm mu" style={{ fontWeight: "400" }}>
            {allergens.length
              ? `${allergens.length} marked. Customers see them on the product page.`
              : "None marked yet. Until you confirm with the kitchen, the app tells customers to ask the team."}
          </p>
        </div>
        <section style={{ display: "flex", flexDirection: "column", gap: "14px", minWidth: "0" }}>
          <h2 className="tt">What one uses</h2>
          {lines.length ? (
            <div className="tw">
              <table className="tb" style={{ minWidth: "480px" }}>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: "46%" }}>
                      Ingredient
                    </th>
                    <th scope="col" style={{ width: "25%" }}>
                      Amount
                    </th>
                    <th scope="col" style={{ width: "21%" }}>
                      In stock
                    </th>
                    <th scope="col" style={{ width: "8%" }}>
                      <span className="sr-only">Remove</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((line, index) => {
                    const item = level(line.itemId);
                    return (
                      <tr key={line.itemId || `new-${index}`}>
                        <th scope="row">
                          {line.itemId ? (
                            item?.name
                          ) : (
                            <select
                              className="inp"
                              aria-label="Ingredient"
                              value=""
                              onChange={(e) => {
                                setLines((all) =>
                                  all.map((l, i) => (i === index ? { ...l, itemId: e.target.value } : l)),
                                );
                                touched();
                              }}
                            >
                              <option value="" disabled>
                                Pick from stock
                              </option>
                              {unused.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </th>
                        <td>
                          <input
                            className="inp"
                            type="text"
                            aria-label={`Amount of ${item?.name ?? "ingredient"}`}
                            placeholder="e.g. 250 g"
                            maxLength={40}
                            value={line.amount}
                            onChange={(e) => {
                              setLines((all) =>
                                all.map((l, i) => (i === index ? { ...l, amount: e.target.value } : l)),
                              );
                              setErrors((all) => ({ ...all, recipe: undefined }));
                              touched();
                            }}
                          />
                        </td>
                        <td className="num">{item ? `${Math.max(0, item.level)} ${item.unit}` : "—"}</td>
                        <td>
                          <button
                            type="button"
                            className="ib"
                            aria-label={`Remove ${item?.name ?? "ingredient"}`}
                            onClick={() => {
                              setLines((all) => all.filter((_, i) => i !== index));
                              touched();
                            }}
                          >
                            <Icon name="close" size={18} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="p mu">Nothing linked yet. Link what one uses, and a count that runs out marks it sold out.</p>
          )}
          {errors.recipe ? (
            <p className="err" role="alert">
              {errors.recipe}
            </p>
          ) : null}
          <div>
            <Button
              variant="secondary"
              size="md"
              disabled={unused.length === 0 || lines.some((l) => !l.itemId)}
              onClick={() => setLines((all) => [...all, { itemId: "", amount: "" }])}
            >
              Add ingredient
            </Button>
          </div>
        </section>
        {failure ? (
          <p className="aviso sm" role="alert">
            {failure}
          </p>
        ) : null}
        <div className="ch">
          <Button variant="primary" size="md" onClick={() => void save()} disabled={state === "saving"}>
            {state === "saved" ? "Saved" : state === "saving" ? "Saving…" : "Save product"}
          </Button>
          <Link href={"/staff/products" as Route} className="brm-btn brm-btn-ghost brm-btn-md lk">
            Cancel
          </Link>
        </div>
      </div>
      <div style={{ flex: "1 1 280px", display: "flex", flexDirection: "column", gap: "14px" }}>
        <h2 className="tt">Photo</h2>
        {imageUrl ? (
          <Image
            src={imageUrl}
            alt={name}
            width={360}
            height={360}
            style={{
              width: "100%",
              maxWidth: "360px",
              height: "auto",
              aspectRatio: "1 / 1",
              objectFit: "cover",
              borderRadius: "16px",
            }}
          />
        ) : (
          <div
            style={{
              width: "100%",
              maxWidth: "360px",
              aspectRatio: "1 / 1",
              borderRadius: "16px",
              background: "var(--line)",
            }}
            aria-hidden="true"
          />
        )}
        <div>
          <Button variant="secondary" size="md" onClick={() => setPicking((p) => !p)} aria-expanded={picking}>
            Change photo
          </Button>
        </div>
        {picking ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px", maxWidth: "360px" }}>
            {photos.map((photo) => (
              <button
                key={photo}
                type="button"
                className="foco"
                aria-pressed={photo === imageUrl}
                aria-label={photo
                  .replace(/^\/photos\//, "")
                  .replace(/\.\w+$/, "")
                  .replace(/-/g, " ")}
                onClick={() => {
                  setImageUrl(photo);
                  setPicking(false);
                  touched();
                }}
                style={{
                  padding: 0,
                  border: photo === imageUrl ? "3px solid var(--berry)" : "2px solid var(--line)",
                  borderRadius: "12px",
                  overflow: "hidden",
                  background: "none",
                  cursor: "pointer",
                }}
              >
                <Image
                  src={photo}
                  alt=""
                  width={112}
                  height={112}
                  style={{ display: "block", width: "100%", height: "auto" }}
                />
              </button>
            ))}
          </div>
        ) : null}
        {product ? (
          <div className="perigo">
            <Button variant="secondary" size="md" onClick={() => void setMenu(!onMenu)}>
              {onMenu ? "Take off the menu" : "Put back on the menu"}
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
