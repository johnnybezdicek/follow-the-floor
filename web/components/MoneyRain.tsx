"use client";
import { useEffect, useMemo, useState } from "react";

const BILLS = ["💵", "💰", "🤑", "💸", "$", "💵", "💵"];

/** Full-screen burst of falling money. Re-trigger by changing `burstKey`.
 *  Fewer pieces and no spin when the device asks for reduced motion. */
export default function MoneyRain({ burstKey, big = false }: { burstKey: number; big?: boolean }) {
  const [active, setActive] = useState(false);
  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const count = reduced ? 8 : big ? 70 : 42;

  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: `${burstKey}-${i}`,
        char: BILLS[i % BILLS.length],
        left: Math.random() * 100,
        delay: Math.random() * 0.9,
        dur: 1.8 + Math.random() * 1.6,
        size: 22 + Math.random() * 26,
        drift: (Math.random() - 0.5) * 160,
        spin: (Math.random() - 0.5) * 720,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [burstKey, count],
  );

  useEffect(() => {
    if (!burstKey) return;
    setActive(true);
    const t = setTimeout(() => setActive(false), 3800);
    return () => clearTimeout(t);
  }, [burstKey]);

  if (!active) return null;
  return (
    <div className="moneyrain" aria-hidden>
      {pieces.map((p) => (
        <span
          key={p.id}
          className={p.char === "$" ? "dollar" : ""}
          style={{
            left: `${p.left}%`,
            fontSize: p.size,
            animationDuration: `${p.dur}s`,
            animationDelay: `${p.delay}s`,
            ["--drift" as string]: `${p.drift}px`,
            ["--spin" as string]: reduced ? "0deg" : `${p.spin}deg`,
          }}
        >
          {p.char}
        </span>
      ))}
    </div>
  );
}
