-- "My card" switch on the You screen (design handoff, Perfil): pushes about new stamps and rewards.
-- On by default, as before this column existed. The Wallet pass keeps updating either way.
ALTER TABLE public.members
  ADD COLUMN card_push_opt_in boolean NOT NULL DEFAULT true;
