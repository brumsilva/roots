import type { Promotion } from "@/lib/types";

/** "On now": offer name in DM Serif Display caps, photo sticker alternating sides (Main). */
export function PromotionList({ promotions }: { promotions: Promotion[] }) {
  return (
    <>
      {promotions.map((promotion, index) => {
        const photo = promotion.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element -- small round sticker
          <img className="disco" src={promotion.image_url} alt="" />
        ) : null;
        const left = index % 2 === 0;
        return (
          <div
            key={promotion.id}
            className="oferta"
            style={index === promotions.length - 1 ? { borderBottom: "0" } : undefined}
          >
            {left ? photo : null}
            <span style={{ flex: "1" }}>
              <span className="serif" style={{ display: "block" }}>
                {promotion.title}
              </span>
              <span className="p" style={{ display: "block", marginTop: "4px" }}>
                {promotion.message}
              </span>
            </span>
            {left ? null : photo}
          </div>
        );
      })}
    </>
  );
}
