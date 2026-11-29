"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { LineChart } from "@/components/Charts";
import MoneyRain from "@/components/MoneyRain";
import Tutorial, { tutorialSeen } from "@/components/Tutorial";
import {
  OWNER_LABEL, STAKE, amountRange, badge, downloadCsv, fmtDate, money, monkeyPercentile, pct, sample, saveRound,
  scorePlay, useJson,
} from "@/lib/game";
import { HORIZONS, HORIZON_LABEL, type Card, type Decision, type Horizon, type Play } from "@/lib/types";

const H_DAYS: Record<Horizon, number> = { "1m": 21, "3m": 63, "6m": 126 };
const ROUND = 10;
const absUsd = (x: number) => `$${Math.abs(Math.round(x)).toLocaleString()}`;

interface Filters { h: Horizon; chamber: string; party: string; year: string; size: string; member: string }
const DEFAULT: Filters = { h: "3m", chamber: "all", party: "all", year: "all", size: "any", member: "" };

function applyFilters(cards: Card[], f: Filters) {
  return cards.filter((c) =>
    (f.chamber === "all" || c.chamber === f.chamber) &&
    (f.party === "all" || c.party === f.party) &&
    (f.year === "all" || c.disclosureDate.startsWith(f.year)) &&
    (f.size === "any" || (c.amountLow ?? 0) >= Number(f.size)) &&
    (!f.member || c.member.toLowerCase().includes(f.member.toLowerCase())));
}

export default function PlayPage() {
  const { data: cards, error } = useJson<Card[]>("cards.json");
  const [f, setF] = useState<Filters>(DEFAULT);
  const [deck, setDeck] = useState<Card[] | null>(null);
  const [i, setI] = useState(0);
  const [plays, setPlays] = useState<Play[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [tut, setTut] = useState<{ open: boolean; thenStart: boolean }>({ open: false, thenStart: false });
  const [burst, setBurst] = useState(0);

  const matching = useMemo(() => (cards ? applyFilters(cards, f) : []), [cards, f]);
  const members = useMemo(() => (cards ? Array.from(new Set(cards.map((c) => c.member))).sort() : []), [cards]);

  if (error) return <div className="wrap"><div className="panel" style={{ marginTop: "2rem" }}><h2>Couldn't load the cards</h2><p>{error}</p></div></div>;
  if (!cards) return <div className="wrap"><p className="muted" style={{ marginTop: "3rem" }}>Loading {""}real disclosures…</p></div>;

  function start() {
    setDeck(sample(matching, ROUND)); setI(0); setPlays([]); setRevealed(false);
    window.scrollTo({ top: 0 });
  }
  function deal() {
    // First-time players get the quick tutorial, then the round starts.
    if (!tutorialSeen()) setTut({ open: true, thenStart: true });
    else start();
  }
  function closeTutorial() {
    const go = tut.thenStart;
    setTut({ open: false, thenStart: false });
    if (go) start();
  }
  function decide(d: Decision) {
    const play = scorePlay(deck![i], d, f.h);
    setPlays((p) => [...p, play]); setRevealed(true);
    if (play.correct) setBurst((b) => b + 1);
  }
  function next() {
    setRevealed(false);
    if (i + 1 >= deck!.length) { saveRound(plays, f.h); setI(i + 1); } else setI(i + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ------------------------------------------------------------ setup ----
  if (!deck) {
    const set = (k: keyof Filters) => (v: string) => setF({ ...f, [k]: v });
    return (
      <div className="wrap narrow" style={{ paddingTop: "2rem" }}>
        <div className="kicker">New round</div>
        <h1>Set up your round</h1>
        <p className="muted">You'll get {ROUND} random real purchases from the pool of {cards.length.toLocaleString()} cards. Filters are optional.</p>
        <div className="panel grid" style={{ gap: "1.1rem" }}>
          <div className="field" style={{ display: "grid", gap: ".35rem" }}>
            <strong className="small">Holding period (how long you keep a copied stock)</strong>
            <Seg value={f.h} onChange={(v) => set("h")(v)} options={HORIZONS.map((h) => [h, HORIZON_LABEL[h]])} />
          </div>
          <div className="grid g3">
            <label className="field">Chamber
              <select value={f.chamber} onChange={(e) => set("chamber")(e.target.value)}>
                <option value="all">Both</option><option value="house">House</option><option value="senate">Senate</option>
              </select></label>
            <label className="field">Party (at time of trade)
              <select value={f.party} onChange={(e) => set("party")(e.target.value)}>
                <option value="all">Any</option><option value="D">Democrat</option><option value="R">Republican</option>
              </select></label>
            <label className="field">Disclosed in
              <select value={f.year} onChange={(e) => set("year")(e.target.value)}>
                <option value="all">Any year</option>
                {["2020", "2021", "2022", "2023", "2024", "2025", "2026"].map((y) => <option key={y}>{y}</option>)}
              </select></label>
            <label className="field">Trade size
              <select value={f.size} onChange={(e) => set("size")(e.target.value)}>
                <option value="any">Any</option><option value="15001">$15k or more</option><option value="50001">$50k or more</option>
              </select></label>
            <label className="field">Member (optional)
              <input type="text" list="members" placeholder="e.g. Pelosi" value={f.member} onChange={(e) => set("member")(e.target.value)} />
              <datalist id="members">{members.map((m) => <option key={m} value={m} />)}</datalist>
            </label>
          </div>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span className="muted small">{matching.length.toLocaleString()} matching cards
              {matching.length > 0 && matching.length < ROUND && ` — round will have ${matching.length}`}</span>
            <div className="row">
              <button className="btn" onClick={() => setTut({ open: true, thenStart: false })}>❓ How to play</button>
              <button className="btn" onClick={() => setF(DEFAULT)}>Reset</button>
              <button className="btn primary" disabled={!matching.length} onClick={deal}>▶ Deal {Math.min(ROUND, matching.length)} cards</button>
            </div>
          </div>
          {!matching.length && <p className="badtxt small">No cards match those filters. Loosen one and try again.</p>}
        </div>
        <Tutorial open={tut.open} onClose={closeTutorial} />
      </div>
    );
  }

  // ------------------------------------------------------------ done -----
  if (i >= deck.length) return <RoundSummary plays={plays} h={f.h} onAgain={start} onSetup={() => setDeck(null)} />;


  // ------------------------------------------------------------ card -----
  const c = deck[i];
  const play = revealed ? plays[plays.length - 1] : null;
  const total = plays.reduce((a, p) => a + p.dollars, 0);
  return (
    <div className="wrap narrow" style={{ paddingTop: "1.5rem" }}>
      <MoneyRain burstKey={burst} />
      <div className="row" style={{ justifyContent: "space-between", marginBottom: ".5rem" }}>
        <span className="small muted">Card {i + 1} of {deck.length} · holding {HORIZON_LABEL[f.h]}</span>
        <span className={"small tnum " + (total >= 0 ? "goodtxt" : "badtxt")} style={{ fontWeight: 700 }}>Round: {money(total)} vs SPY</span>
      </div>
      <div className="progress" aria-hidden><div style={{ width: `${((i + (revealed ? 1 : 0)) / deck.length) * 100}%` }} /></div>

      <article className="panel tradecard pop" key={c.id} style={{ marginTop: "1rem" }}>
        <div className="ribbon">
          <div className="row" style={{ gap: ".4rem" }}>
            <span className={"chip " + (c.party ?? "")}>{c.party ?? "?"}-{c.state}{c.chamber === "house" && c.district !== null ? `-${c.district}` : ""}</span>
            <span className="chip">{c.chamber === "house" ? "House" : "Senate"}</span>
            {c.late && <span className="chip warn">⚠ Filed late ({c.lagDays} days)</span>}
            {c.othersBought30d > 0 && <span className="chip">👥 {c.othersBought30d} other member{c.othersBought30d > 1 ? "s" : ""} bought this in last 30 days</span>}
          </div>
        </div>
        <p style={{ marginTop: ".9rem", marginBottom: 0 }}><strong>{c.member}</strong> disclosed a <strong>purchase</strong> by {OWNER_LABEL[c.owner] ?? c.owner}</p>
        <div className="row" style={{ alignItems: "baseline", gap: ".75rem" }}>
          <div className="ticker">{c.ticker}</div>
          <div className="muted">{c.company}</div>
        </div>
        <div className="facts">
          <Fact k="Amount (range)" v={amountRange(c)} />
          <Fact k="Traded on" v={fmtDate(c.tradeDate)} />
          <Fact k="Made public" v={fmtDate(c.disclosureDate)} s={`${c.lagDays} days later`} />
          <Fact k="Stock since trade" v={pct(c.movedSinceTrade)} s={`SPY ${pct(c.spyMovedSinceTrade)}`} />
        </div>
        <p className="small muted" style={{ margin: 0 }}>
          It's {fmtDate(c.disclosureDate)}. This is everything the public knew. Copy = buy at the close on {fmtDate(c.entryDate)} and hold {HORIZON_LABEL[f.h]}.{" "}
          <a href={c.sourceUrl} target="_blank" rel="noreferrer">Original filing ↗</a>
        </p>

        {!revealed ? (
          <div className="row" style={{ marginTop: "1.2rem" }}>
            <button className="btn skip" onClick={() => decide("skip")}>✖ Skip it</button>
            <button className="btn copy" onClick={() => decide("copy")}>✔ Copy it</button>
          </div>
        ) : (
          <Reveal c={c} play={play!} h={f.h} onNext={next} last={i + 1 >= deck.length} />
        )}
      </article>
    </div>
  );
}

function Reveal({ c, play, h, onNext, last }: { c: Card; play: Play; h: Horizon; onNext: () => void; last: boolean }) {
  const r = c.returns[h];
  const end = H_DAYS[h];
  const idx = c.path.t.map((t, k) => (t <= end ? k : -1)).filter((k) => k >= 0);
  const t = idx.map((k) => c.path.t[k]);
  const win = play.correct;
  return (
    <div className="pop" style={{ marginTop: "1.2rem", display: "grid", gap: "1rem" }}>
      <div className={"result " + (win ? "win" : "lose")}>
        <div style={{ fontSize: "1.8rem" }} aria-hidden>{win ? "✅" : "❌"}</div>
        <div>
          <div className="big">
            {win ? <span className="cashpop">💵 Good call</span> : "Bad call"} ·{" "}
            {play.decision === "copy" ? `${money(play.dollars)} vs SPY`
              : (r.excess ?? 0) <= 0 ? `Saved ${absUsd((r.excess ?? 0) * STAKE)} vs SPY` : `Missed ${absUsd((r.excess ?? 0) * STAKE)} vs SPY`}
          </div>
          <div className="tnum">
            {c.ticker} {pct(r.stock)} vs SPY {pct(r.spy)} over {HORIZON_LABEL[h]} →{" "}
            <strong>{pct(r.excess)}</strong> after 0.2% trading cost.
            {play.decision === "skip" && (r.excess ?? 0) > 0 && ` Copying would have made ${money((r.excess ?? 0) * STAKE)} more than SPY.`}
            {play.decision === "skip" && (r.excess ?? 0) <= 0 && ` Copying would have trailed SPY by ${absUsd((r.excess ?? 0) * STAKE)}. You avoided it.`}
            {play.decision === "skip" && <span className="muted small"> (Skipping keeps your $1,000 in SPY, so your score doesn't change.)</span>}
          </div>
        </div>
      </div>
      <LineChart
        ariaLabel={`${c.ticker} versus SPY, indexed to 1 at your entry`}
        x={t}
        series={[
          { name: c.ticker, color: "var(--series-stock)", values: idx.map((k) => c.path.stock[k]) },
          { name: "SPY (S&P 500)", color: "var(--series-spy)", values: idx.map((k) => c.path.spy[k]), dashed: true },
        ]}
        xFmt={(v) => (v < 0 ? `${-v} trading days before you could buy` : v === 0 ? "Your entry" : `Day ${v} after entry`)}
        yFmt={(v) => `${((v - 1) * 100).toFixed(0)}%`}
        shadeBefore={{ x: 0, label: "Before the public knew" }}
        markers={[...(t[0] <= -8 ? [{ x: t[0], label: "Trade" }] : []), { x: 0, label: t[0] <= -8 ? "You buy" : "Trade → you buy" },
          { x: t[t.length - 1], label: HORIZON_LABEL[h] }]}
      />
      <div className="small muted">
        {r.member !== null && <>If the member's own trade date is used instead, the same {HORIZON_LABEL[h]} return vs SPY would have been <strong>{pct(r.member)}</strong>. </>}
        {c.amended && <>⚠ This filing was later amended{c.amendmentChanged ? " with changed details" : ""}; the card shows what was public at the time. </>}
        {c.manualExtraction && <>This filing was a hard-to-read scan, transcribed or corrected by hand by the data publisher. </>}
      </div>
      <button className="btn primary" onClick={onNext}>{last ? "See my results →" : "Next card →"}</button>
    </div>
  );
}

function RoundSummary({ plays, h, onAgain, onSetup }: { plays: Play[]; h: Horizon; onAgain: () => void; onSetup: () => void }) {
  const dollars = plays.reduce((a, p) => a + p.dollars, 0);
  const correct = plays.filter((p) => p.correct).length;
  const copyAll = plays.reduce((a, p) => a + (p.card.returns[h].excess ?? 0) * STAKE, 0);
  const pctile = useMemo(() => monkeyPercentile(plays.map((p) => p.card), h, dollars), [plays, h, dollars]);
  const b = badge(dollars, correct, plays.length);
  const [rain, setRain] = useState(0);
  useEffect(() => { if (dollars > 0) setRain(1); }, [dollars]);
  return (
    <div className="wrap narrow" style={{ paddingTop: "2rem" }}>
      <MoneyRain burstKey={rain} big />
      <div className="panel pop" style={{ textAlign: "center" }}>
        <div style={{ fontSize: "3rem" }} aria-hidden>{b.icon}</div>
        <div className="kicker">Round complete</div>
        <h1 style={{ marginBottom: ".25rem" }}>{b.name}</h1>
        <p className="muted">{b.text}</p>
      </div>
      <div className="grid g3" style={{ marginTop: "1rem" }}>
        <div className="tile"><div className="k">You vs SPY</div><div className={"v " + (dollars >= 0 ? "goodtxt" : "badtxt")}>{money(dollars)}</div><div className="s">$1,000 per copied card</div></div>
        <div className="tile"><div className="k">Right calls</div><div className="v">{correct}/{plays.length}</div><div className="s">coin flip ≈ {Math.round(plays.length / 2)}</div></div>
        <div className="tile"><div className="k">Beat coin-flippers</div><div className="v">{Math.round(pctile * 100)}%</div><div className="s">of 4,000 random players on these cards</div></div>
      </div>
      <div className="callout" style={{ marginTop: "1rem" }}>
        Copying <em>all {plays.length}</em> of these cards would have made <strong>{money(copyAll)}</strong> vs SPY. One round is tiny,
        so luck dominates. <Link href="/truth/">The Truth</Link> runs the same test on every disclosed purchase from 2020–2025.
      </div>
      <h2>Your cards</h2>
      <div className="panel tablewrap" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>Stock</th><th>Member</th><th>You</th><th className="num">vs SPY</th><th className="num">$</th><th>Filing</th></tr></thead>
          <tbody>
            {plays.map((p) => (
              <tr key={p.card.id}>
                <td><strong>{p.card.ticker}</strong><div className="small muted">{p.card.company}</div></td>
                <td>{p.card.member}<div className="small muted">{p.card.party}-{p.card.state} · {fmtDate(p.card.disclosureDate)}</div></td>
                <td>{p.correct ? "✅" : "❌"} {p.decision === "copy" ? "Copied" : "Skipped"}</td>
                <td className="num">{pct(p.excess)}</td>
                <td className="num">{p.decision === "copy" ? money(p.dollars)
                  : <span className="muted small">{p.excess <= 0 ? `dodged −${absUsd(p.excess * STAKE)}` : `missed +${absUsd(p.excess * STAKE)}`}</span>}</td>
                <td><a href={p.card.sourceUrl} target="_blank" rel="noreferrer">PDF ↗</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="row" style={{ marginTop: "1rem" }}>
        <button className="btn primary" onClick={onAgain}>▶ Play again</button>
        <button className="btn" onClick={onSetup}>Change filters</button>
        <button className="btn" onClick={() => downloadCsv(plays, h)}>⬇ Export round (CSV)</button>
      </div>
      <p className="small muted" style={{ marginTop: "1rem" }}>
        Next research step: open a filing you got wrong and ask <em>what was knowable</em> on the disclosure date. A good outcome isn't proof
        of inside information, and a bad one isn't proof of innocence.
      </p>
    </div>
  );
}

function Fact({ k, v, s }: { k: string; v: string; s?: string }) {
  return <div className="fact"><div className="k">{k}</div><div className="v">{v}</div>{s && <div className="small muted">{s}</div>}</div>;
}

function Seg({ value, onChange, options }: { value: string; onChange: (v: any) => void; options: [string, string][] }) {
  return (
    <div className="seg" role="group">
      {options.map(([v, l]) => <button key={v} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}
