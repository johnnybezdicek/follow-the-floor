"use client";
import { useEffect, useRef, useState } from "react";

const KEY = "ftf-tutorial-done-v1";

export function tutorialSeen(): boolean {
  try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
}
function markSeen() {
  try { localStorage.setItem(KEY, "1"); } catch { /* storage blocked: tutorial just shows again */ }
}

const STEPS = [
  {
    icon: "🏛️",
    title: "You're looking at a real trade",
    body: (
      <>Each card is a real stock purchase a member of Congress disclosed. You see it <b>exactly as the public did on the day it was filed</b>, often weeks after the trade.</>
    ),
    demo: (
      <div className="tdemo">
        <span className="chip D">D-CA</span> <span className="chip">House</span>
        <div className="tdemo-ticker">NVDA</div>
        <div className="small muted">$15,001 – $50,000 · bought by their spouse</div>
      </div>
    ),
  },
  {
    icon: "🔎",
    title: "Read the clues",
    body: (
      <><b>Amount</b> is a range, never exact. <b>Owner</b> is often a spouse or child, not the member. <b>Made public</b> shows the delay. <b>Stock since trade</b> shows how much it already moved before you could act.</>
    ),
    demo: (
      <div className="tdemo grid2">
        <div className="fact"><div className="k">Made public</div><div className="v">38 days later</div></div>
        <div className="fact"><div className="k">Stock since trade</div><div className="v">+6.2%</div></div>
      </div>
    ),
  },
  {
    icon: "🎯",
    title: "Copy it or skip it",
    body: (
      <><b>Copy</b> moves $1,000 of your money from the S&amp;P 500 (SPY) into that stock the day after it was disclosed. <b>Skip</b> leaves it in SPY. Pick a holding period: 1, 3 or 6 months.</>
    ),
    demo: (
      <div className="row" style={{ marginTop: ".5rem" }}>
        <span className="btn skip" style={{ pointerEvents: "none" }}>✖ Skip it</span>
        <span className="btn copy" style={{ pointerEvents: "none" }}>✔ Copy it</span>
      </div>
    ),
  },
  {
    icon: "💵",
    title: "Beat the index, make it rain",
    body: (
      <>A <b>good call</b> is copying a stock that beat SPY, or skipping one that didn't. You'll see the chart, the original filing, and how you stack up against coin-flippers. 10 cards per round. Good luck!</>
    ),
    demo: <div className="tdemo-money" aria-hidden>💵 💰 🤑 💸 💵</div>,
  },
];

export default function Tutorial({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState(0);
  const nextRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (open) { setStep(0); setTimeout(() => nextRef.current?.focus(), 30); } }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      if (e.key === "ArrowRight") setStep((s) => Math.min(s + 1, STEPS.length - 1));
      if (e.key === "ArrowLeft") setStep((s) => Math.max(s - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function finish() { markSeen(); onClose(); }
  if (!open) return null;
  const s = STEPS[step], last = step === STEPS.length - 1;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="tut-title">
      <div className="modal panel pop stripe-top" key={step}>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <span className="kicker">How to play · {step + 1} of {STEPS.length}</span>
          <button className="linkbtn" onClick={finish}>Skip tutorial</button>
        </div>
        <div style={{ fontSize: "2.4rem", marginTop: ".5rem" }} aria-hidden>{s.icon}</div>
        <h2 id="tut-title" style={{ margin: ".25rem 0 .5rem" }}>{s.title}</h2>
        <p className="muted" style={{ margin: 0 }}>{s.body}</p>
        {s.demo}
        <div className="dots" aria-hidden>{STEPS.map((_, i) => <i key={i} className={i === step ? "on" : ""} />)}</div>
        <div className="row" style={{ justifyContent: "space-between" }}>
          <button className="btn" onClick={() => setStep(step - 1)} disabled={step === 0} style={{ visibility: step === 0 ? "hidden" : "visible" }}>← Back</button>
          <button ref={nextRef} className="btn primary" onClick={() => (last ? finish() : setStep(step + 1))}>
            {last ? "Let's play ▶" : "Next →"}
          </button>
        </div>
      </div>
    </div>
  );
}
