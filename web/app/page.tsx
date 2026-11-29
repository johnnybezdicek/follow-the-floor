"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { emptyStats, loadStats, money, pct, resetStats, useJson, type PlayerStats } from "@/lib/game";

export default function Home() {
  const [me, setMe] = useState<PlayerStats>(emptyStats());
  useEffect(() => setMe(loadStats()), []);
  const { data: stats } = useJson<any>("stats.json");
  const copy3 = stats?.horizons?.["3m"]?.copy;

  return (
    <div className="wrap">
      <section className="hero">
        <div className="kicker">A game built on real congressional disclosures</div>
        <h1>Can you beat the market by <span className="b">copying</span> <span className="r">Congress</span>?</h1>
        <p className="muted" style={{ fontSize: "1.15rem", maxWidth: 680 }}>
          Members of Congress must disclose their stock trades — but only <em>weeks later</em>. You'll see a real
          purchase exactly as the public saw it on the day it was filed. <strong>Copy it</strong> or <strong>skip it</strong>,
          then find out what happened next versus simply holding the S&amp;P 500.
        </p>
        <div className="row" style={{ marginTop: "1.25rem" }}>
          <Link href="/play/" className="btn primary" style={{ fontSize: "1.1rem", padding: ".9rem 1.5rem" }}>▶ Play a round</Link>
          <Link href="/truth/" className="btn">See the research</Link>
        </div>
      </section>

      <div className="grid g3">
        <div className="panel stripe-top">
          <div style={{ fontSize: "1.8rem" }}>🗂️</div>
          <h3>1 · Read the filing</h3>
          <p className="muted">Who bought, how much (a range — never an exact amount), when they traded, when they told the public,
            and how far the stock already moved in between.</p>
        </div>
        <div className="panel stripe-top">
          <div style={{ fontSize: "1.8rem" }}>🔵🔴</div>
          <h3>2 · Copy or skip</h3>
          <p className="muted">Copy moves $1,000 of your index money into that stock the day after it was disclosed. Skip leaves it in SPY.</p>
        </div>
        <div className="panel stripe-top">
          <div style={{ fontSize: "1.8rem" }}>📊</div>
          <h3>3 · See the truth</h3>
          <p className="muted">The reveal shows the stock against SPY, links to the original filing, and tells you whether coin-flipping would have done better.</p>
        </div>
      </div>

      <h2>Your record</h2>
      {me.rounds === 0 ? (
        <div className="panel"><p className="muted">No rounds yet. Your scores are saved on this device only.</p></div>
      ) : (
        <>
          <div className="grid g4">
            <div className="tile"><div className="k">Rounds</div><div className="v">{me.rounds}</div><div className="s">{me.cards} cards</div></div>
            <div className="tile"><div className="k">Lifetime vs SPY</div><div className={"v " + (me.dollars >= 0 ? "goodtxt" : "badtxt")}>{money(me.dollars)}</div><div className="s">per $1,000 copied</div></div>
            <div className="tile"><div className="k">Right calls</div><div className="v">{Math.round((me.correct / Math.max(me.cards, 1)) * 100)}%</div><div className="s">coin flip ≈ 50%</div></div>
            <div className="tile"><div className="k">Best round</div><div className="v">{money(me.best ?? 0)}</div><div className="s">Win streak {me.streak} (best {me.bestStreak})</div></div>
          </div>
          <p className="small"><button className="btn" style={{ padding: ".35rem .7rem", marginTop: ".75rem" }}
            onClick={() => { resetStats(); setMe(emptyStats()); }}>Reset my stats</button></p>
        </>
      )}

      {copy3 && (
        <div className="callout" style={{ marginTop: "2rem" }}>
          <strong>Spoiler from the data:</strong> across {copy3.n.toLocaleString()} disclosed purchases (2020–2025), copying
          each one for 3 months returned <strong>{pct(copy3.mean, 2)}</strong> versus SPY on average after costs — statistically
          indistinguishable from zero. <Link href="/truth/">See why →</Link>
        </div>
      )}
    </div>
  );
}
