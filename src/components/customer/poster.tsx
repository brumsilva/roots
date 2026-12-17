import { BigNumber, Mark } from "@/components/brand/mark";
import { StampRow } from "@/components/brand/stamps";
import { plural } from "@/lib/format";
import { lookFor, rewardWord, stampsToGo } from "@/lib/program-look";
import type { ProgramBalance } from "@/lib/types";

/** The poster line, read whole by screen readers: "3 coffees to your free one". */
export function posterTitle(program: ProgramBalance): { spoken: string; first: string; second: string } {
  const look = lookFor(program);
  const toGo = stampsToGo(program);
  if (toGo === 0) {
    return { spoken: "Free.", first: `This ${rewardWord(program.reward)}`, second: "is on us" };
  }
  const [lead, tail] = look.line;
  const words = plural(toGo, look.word).split(" ").slice(1).join(" ");
  return { spoken: `${toGo}`, first: `${words} ${lead}`, second: tail };
}

/** One poster of the home screen (design-handoff/source/Main). */
export function Poster({ program, hidden }: { program: ProgramBalance; hidden: boolean }) {
  const look = lookFor(program);
  const ready = program.ready > 0;
  const field = ready ? "var(--terracotta)" : look.field;
  const text = ready ? "var(--on-accent)" : look.text;
  const toGo = stampsToGo(program);
  const title = posterTitle(program);
  const place = ready ? { right: 10, top: 212, width: 250, height: 206 } : look.place;
  const mascot = ready ? "corre" : look.mascot;
  const motion = ready ? "corre" : look.motion;

  return (
    <section className="pst" aria-hidden={hidden} style={{ background: field, color: text }}>
      {ready ? (
        <BigNumber value={0} color={text} style={{ position: "absolute", left: "20px", top: "164px" }} />
      ) : (
        <BigNumber value={toGo} color={text} style={{ position: "absolute", left: "20px", top: "160px" }} />
      )}
      <div
        className="anda"
        style={{ position: "absolute", right: `${place.right}px`, top: `${place.top}px`, width: `${place.width}px` }}
      >
        <span className={`bicho ${motion}`}>
          <Mark name={mascot} width={place.width} height={place.height} color={ready ? "#fcf4e2" : look.mascotColor} />
        </span>
      </div>
      <h1 className="mov" style={{ position: "absolute", left: "20px", right: "20px", top: "400px" }}>
        <span className="sr-only">{title.spoken} </span>
        {title.first}
        <br />
        {title.second}
      </h1>
      <StampRow
        filled={program.progress}
        goal={program.stampsRequired}
        emptyColor={text}
        style={{ position: "absolute", left: "18px", right: "18px", top: "486px" }}
      />
      {toGo === 0 && program.ready > 1 ? <span className="sr-only">{program.ready} rewards ready.</span> : null}
    </section>
  );
}
