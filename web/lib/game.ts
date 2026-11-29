"use client";
import { useEffect, useState } from "react";
import type { Card, Decision, Horizon, Play } from "./types";

// ---------------------------------------------------------------- data ----
const cache: Record<string, unknown> = {};
export function useJson<T>(name: string): { data: T | null; error: string | null } {
  const [data, setData] = useState<T | null>((cache[name] as T) ?? null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (cache[name]) return;
    fetch(`/data/${name}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((j) => {
        cache[name] = j;
        setData(j);
      })
      .catch((e) => setError(`Could not load ${name} (${e.message}). Try reloading the page.`));
  }, [name]);
  return { data, error };
}

// ---------------------------------------------------------- formatting ----
export const pct = (x: number | null | undefined, d = 1) =>
  x === null || x === undefined || Number.isNaN(x) ? "—" : `${x >= 0 ? "+" : ""}${(x * 100).toFixed(d)}%`;
export const money = (x: number) => `${x >= 0 ? "+" : "−"}$${Math.abs(Math.round(x)).toLocaleString()}`;
export const usd = (x: number | null) => (x === null ? "?" : `$${x.toLocaleString()}`);
export const amountRange = (c: Card) =>
  c.amountLow === null ? "Amount not disclosed" : c.amountHigh === null ? `Over ${usd(c.amountLow)}` : `${usd(c.amountLow)} – ${usd(c.amountHigh)}`;
export const OWNER_LABEL: Record<string, string> = {
  self: "the member", spouse: "their spouse", dependent_child: "a dependent child", joint: "joint account",
  not_indicated: "owner not stated",
};
export const fmtDate = (s: string) =>
  new Date(s + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

// ------------------------------------------------------------- scoring ----
export const STAKE = 1000; // each "Copy" moves $1,000 out of SPY into the stock

export function scorePlay(card: Card, decision: Decision, h: Horizon): Play {
  const ex = card.returns[h].excess ?? 0;
  return {
    card, decision, excess: ex,
    dollars: decision === "copy" ? ex * STAKE : 0,
    correct: decision === "copy" ? ex > 0 : ex <= 0,
  };
}

/** Share of random "coin-flip" players (same cards) the player beat. */
export function monkeyPercentile(cards: Card[], h: Horizon, playerDollars: number, sims = 4000): number {
  let beaten = 0;
  for (let s = 0; s < sims; s++) {
    let tot = 0;
    for (const c of cards) if (Math.random() < 0.5) tot += (c.returns[h].excess ?? 0) * STAKE;
    if (playerDollars > tot) beaten++;
  }
  return beaten / sims;
}

export function badge(dollars: number, correct: number, n: number) {
  const acc = correct / n;
  if (dollars > 150 && acc >= 0.7) return { icon: "🏛️", name: "Floor Leader", text: "Huge round. Remember: one round is mostly luck — check The Truth." };
  if (dollars > 0) return { icon: "📈", name: "Insider Instincts", text: "You beat the index this round. Could you do it 100 rounds in a row?" };
  if (acc >= 0.6) return { icon: "🧠", name: "Sharp Skipper", text: "You lost a little, but your calls were mostly right." };
  if (dollars > -50) return { icon: "🛋️", name: "Index Fund Enjoyer", text: "Basically matched SPY. Honestly? That's the research answer too." };
  return { icon: "🧾", name: "Late to the Filing", text: "Copying didn't pay. By disclosure time, the news is old." };
}

export function sample<T>(arr: T[], n: number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

// ---------------------------------------------------- per-player stats ----
export interface PlayerStats {
  rounds: number; cards: number; correct: number; dollars: number; best: number | null;
  streak: number; bestStreak: number; history: { at: string; dollars: number; correct: number; n: number; h: Horizon }[];
}
const KEY = "ftf-player-v1";
export const emptyStats = (): PlayerStats => ({ rounds: 0, cards: 0, correct: 0, dollars: 0, best: null, streak: 0, bestStreak: 0, history: [] });

export function loadStats(): PlayerStats {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...emptyStats(), ...JSON.parse(raw) } : emptyStats();
  } catch {
    return emptyStats();
  }
}
export function saveRound(plays: Play[], h: Horizon): PlayerStats {
  const s = loadStats();
  const dollars = plays.reduce((a, p) => a + p.dollars, 0);
  const correct = plays.filter((p) => p.correct).length;
  s.rounds += 1; s.cards += plays.length; s.correct += correct; s.dollars += dollars;
  s.best = s.best === null ? dollars : Math.max(s.best, dollars);
  s.streak = dollars > 0 ? s.streak + 1 : 0;
  s.bestStreak = Math.max(s.bestStreak, s.streak);
  s.history = [{ at: new Date().toISOString(), dollars, correct, n: plays.length, h }, ...s.history].slice(0, 25);
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode: stats just don't persist */ }
  return s;
}
export function resetStats() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

// ------------------------------------------------------------- export -----
export function downloadCsv(plays: Play[], h: Horizon) {
  const head = ["member", "party", "state", "chamber", "owner", "ticker", "company", "amount_low", "amount_high",
    "trade_date", "disclosure_date", "entry_date", "lag_days", "your_decision", `stock_return_${h}`, `spy_return_${h}`,
    `excess_after_cost_${h}`, "dollars_vs_spy", "correct", "amended", "source_url", "event_id"];
  const esc = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rows = plays.map((p) => { const c = p.card, r = c.returns[h]; return [c.member, c.party, c.state, c.chamber, c.owner, c.ticker, c.company,
    c.amountLow, c.amountHigh, c.tradeDate, c.disclosureDate, c.entryDate, c.lagDays, p.decision, r.stock, r.spy, r.excess,
    p.dollars.toFixed(2), p.correct, c.amended, c.sourceUrl, c.id].map(esc).join(","); });
  const blob = new Blob([[head.join(","), ...rows].join("\n")], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `follow-the-floor-round-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}
