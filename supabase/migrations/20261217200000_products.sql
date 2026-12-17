-- Menu (design handoff phase 6: Cardapio, Produto, PainelProdutos, PainelProduto; 04-regras-e-api.md).
-- Prices are in cents. With no allergen marked, the app tells customers to ask the team.

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  -- One line for the menu list; the full description is on the product page.
  summary text NULL CHECK (summary IS NULL OR length(summary) <= 120),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 500),
  price_cents integer NOT NULL CHECK (price_cents > 0 AND price_cents <= 100000),
  -- Which card it earns a stamp on; NULL earns nothing.
  program_id text NULL REFERENCES public.loyalty_programs (id),
  image_url text NULL CHECK (image_url IS NULL OR image_url ~ '^/[\w./-]+$'),
  photo_alt text NULL,
  position integer NOT NULL DEFAULT 0,
  on_menu boolean NOT NULL DEFAULT true,
  sold_out boolean NOT NULL DEFAULT false,
  updated_by uuid NULL REFERENCES public.staff (id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_menu_idx ON public.products (position, name) WHERE on_menu;
CREATE TRIGGER products_touch_updated_at BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.roots_touch_updated_at();
SELECT public.roots_lock_down('public.products');

-- The 14 allergens EU law asks food businesses to declare.
CREATE TABLE public.product_allergens (
  product_id uuid NOT NULL REFERENCES public.products (id) ON DELETE CASCADE,
  allergen text NOT NULL CHECK (allergen IN (
    'gluten', 'milk', 'eggs', 'nuts', 'peanuts', 'soya', 'sesame', 'fish',
    'crustaceans', 'molluscs', 'celery', 'mustard', 'sulphites', 'lupin'
  )),
  PRIMARY KEY (product_id, allergen)
);
SELECT public.roots_lock_down('public.product_allergens');

INSERT INTO public.products (slug, name, summary, description, price_cents, program_id, image_url, photo_alt, position, sold_out) VALUES
  ('house-acai', 'House açaí', 'Kiwi, strawberry, blueberry, granola',
   'Frozen açaí, kiwi, strawberry, blueberry and our own granola.', 990, 'bowl',
   '/photos/house-acai.jpg', 'Açaí bowl with kiwi, strawberry, blueberry and granola', 1, false),
  ('latte', 'Latte', 'Double espresso, your choice of milk',
   'A double espresso with steamed milk. Ask for oat, soya or regular.', 450, 'coffee',
   '/photos/latte.jpg', 'Latte with leaf latte art', 2, false),
  ('granola-bowl', 'Granola bowl', 'Blackberry, banana, strawberry',
   'Our own granola with blackberry, banana and strawberry.', 990, 'bowl',
   '/photos/granola-bowl.jpg', 'Granola bowl with blackberries, banana and strawberries', 3, false),
  ('hot-sandwich', 'Hot sandwich', 'Baked fresh, made to go',
   'Baked fresh every morning and made to go.', 1200, 'sandwich',
   '/photos/hot-sandwich.jpg', 'Toasted sandwich cut in half', 4, true),
  ('banana-acai', 'Banana açaí', 'Almond, goji, blueberry',
   'Frozen açaí with banana, almond, goji and blueberry.', 990, 'bowl',
   '/photos/banana-acai.jpg', 'Açaí bowl with banana, almond, goji and blueberry', 5, false);
