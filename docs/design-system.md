# Bramble design system (as built)

The approved design is in `design-handoff/`. This file says where it lives in the code and the
rules to keep when adding a screen. When this file and `design-handoff/01-design-system.md`
disagree, the handoff wins.

## Where things are

| What | File |
|---|---|
| Tailwind theme (only Bramble colours exist, `--color-*: initial`) | `src/app/globals.css` |
| Handoff classes for screens (`.tela`, `.cab`, `.pag`, `.menu`, `.cabp`, `.tb`, `.dlg`, `.sw`, …) | `src/styles/roots.css` |
| Components (`.brm-btn`, `.brm-chip`, `.brm-badge`) | `src/styles/bramble.css`, `src/components/ui/bramble.tsx` |
| Mascots and wordmark (handoff SVGs, never redrawn) | `src/components/brand/mark.tsx` |
| Customer and staff headers on the wave | `src/components/customer/page-header.tsx`, `src/components/staff/panel-header.tsx` |
| Card colours per programme | `src/lib/program-look.ts` (driven by `loyalty_programs.color`) |

## Tokens

| Token | Value | Use |
|---|---|---|
| `--surface` | `#fcf4e2` | Page background. Never plain white. |
| `--surface-raised` | `#fffaf0` | Cards, inputs. |
| `--ink` / `--ink-muted` | `#282627` / `#5e5459` | Text. |
| `--line` | `#e6d9c3` | Borders and dividers. |
| `--berry` / `--on-berry` | `#653870` / `#fcf4e2` | One berry moment per screen: the main action. |
| `--berry-soft`, `--peach`, `--terracotta`, `--blush`, `--mauve` | | Header fields, chips, badges. Text on them is `--on-accent`. |
| `--error` | `#b42318` | Errors only. Terracotta is never an error. |
| Space | 4, 8, 12, 16, 24, 32, 48, 64 | `--space-1` … `--space-16` |
| Radius | 8, 16, 28, pill | `--radius-sm/md/lg/pill` |

Type: Titan One for display (`.dl`, `.dm`), DM Sans for everything else (`.tt`, `.st`, `.p`, `.sm`,
`.lb`), DM Serif for offer posters, Patrick Hand for the mascot's speech. All numbers in tables
use `.num` (tabular figures).

## Rules

- **Copy** is en-IE, short, in the café's voice. Times read "2pm", "8:41am"; dates "Fri 18 Dec".
  Never guess someone's gender: "They’re signed out…".
- **Targets** are at least 44 × 44 px. Every icon button has an `aria-label`.
- **Focus** is the 3 px berry ring with a 2 px gap; never remove it.
- **Dialogs** use `.veu` + `.dlg` with `role="dialog"`, `aria-modal`, focus on open and Escape to close.
- **Motion** comes from `design-handoff/03-animacoes.md`. Under `prefers-reduced-motion` every
  animation stops (`globals.css`); `e2e/customer.spec.ts` checks it.
- **Status and errors**: `.aviso` with `role="status"` for results, `.err` with `role="alert"` for errors.
- **Class strings**: the Tailwind Prettier plugin trims a leading space inside template strings,
  so write both full alternatives (`on ? "mi on" : "mi"`) instead of `` `mi${on ? " on" : ""}` ``.
- Accessibility is checked with axe on the main screens (`e2e/a11y.spec.ts`): no serious or
  critical violations.
