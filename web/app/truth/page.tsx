"use client";
import Link from "next/link";
import { useState } from "react";
import { LineChart, ZeroBars } from "@/components/Charts";
import { pct, useJson } from "@/lib/game";
import { HORIZONS, HORIZON_LABEL, type Horizon, type Summary } from "@/lib/types";

const ciTxt = (s?: Summary) => (s?.ci95 ? `${pct(s.ci95[0], 2)} to ${pct(s.ci95[1], 2)}` : "—");
const includesZero = (s?: Summary) => !!s?.ci95 && s.ci95[0] < 0 && s.ci95[1] > 0;

export default function Truth() {
  const { data: st, error } = useJson<any>("stats.json");
  const [h, setH] = useState<Horizon>("3m");
  if (error) return <div className="wrap"><div className="panel" style={{ marginTop: "2rem" }}>{error}</div></div>;
  if (!st) return <div className="wrap"><p className="muted" style={{ marginTop: "3rem" }}>Loading research…</p></div>;
  const S = st.horizons[h];
  const copy: Summary = S.copy;
  const p = st.portfolio;
  const wf = st.waterfall.purchase.waterfall as { step: string; remaining: number; reason: any }[];

  return (
    <div className="wrap" style={{ paddingTop: "2rem" }}>
      <div className="kicker">The Truth · research results</div>
      <h1>Copying Congress after disclosure doesn't beat the index.</h1>
      <p className="muted" style={{ maxWidth: 760 }}>
        We ran the game's rule on <strong>every</strong> usable disclosed stock purchase with a 2020–2025 trade date: buy at the close on the first trading
        day after the filing became public, hold, and compare with SPY over the same days, minus a 0.2% round-trip trading cost.
      </p>
      <div className="row" style={{ margin: "1rem 0" }}>
        <span className="small muted">Holding period:</span>
        <div className="seg" role="group">
          {HORIZONS.map((x) => <button key={x} aria-pressed={h === x} onClick={() => setH(x)}>{HORIZON_LABEL[x]}</button>)}
        </div>
      </div>

      <div className="grid g4">
        <div className="tile"><div className="k">Avg. return vs SPY</div><div className="v">{pct(copy.mean, 2)}</div><div className="s">95% CI {ciTxt(copy)}</div></div>
        <div className="tile"><div className="k">Beat SPY</div><div className="v">{pct(copy.hit_rate, 0).replace("+", "")}</div><div className="s">of {copy.n.toLocaleString()} trades</div></div>
        <div className="tile"><div className="k">Member's own timing</div><div className="v">{pct(S.member_timing.mean, 2)}</div><div className="s">entering on the trade date (not available to you)</div></div>
        <div className="tile"><div className="k">Random stocks, same dates</div><div className="v">{pct(S.dartboard.mean_of_means, 2)}</div><div className="s">dartboard avg; Congress beat {Math.round(S.dartboard.share_of_dartboards_beaten * 100)}% of {S.dartboard.reps} runs</div></div>
      </div>
      <p className="small muted" style={{ marginTop: ".6rem" }}>
        {includesZero(copy) ? "The 95% confidence interval includes zero: the evidence cannot tell copying apart from just holding SPY." :
          "The 95% confidence interval excludes zero at this horizon."} Intervals use a block bootstrap by disclosure month, because trades disclosed in the same
        month share market conditions.
      </p>

      <h2>How does copying compare?</h2>
      <div className="panel">
        <ZeroBars ariaLabel={`Average ${HORIZON_LABEL[h]} return versus SPY for several strategies`} fmt={(v) => pct(v, 2)} rows={[
          { label: "Copy at disclosure (the game)", value: copy.mean, ci: copy.ci95, highlight: true, note: `n = ${copy.n.toLocaleString()}` },
          { label: "Member's own trade date", value: S.member_timing.mean, ci: S.member_timing.ci95, note: "Hypothetical — the public can't trade on this date" },
          { label: "Stocks members SOLD (after disclosure)", value: S.sales_after_disclosure.mean, ci: S.sales_after_disclosure.ci95, note: "If sales signalled bad news this would be negative" },
          { label: "Random stock, same dates", value: S.dartboard.mean_of_means, ci: [S.dartboard.p5, S.dartboard.p95], note: "5th–95th percentile of 200 dartboard runs" },
          { label: "Each member weighted equally", value: S.equal_weight_per_member.mean, note: `${S.equal_weight_per_member.n} members; no CI` },
          { label: `Without top filer (${st.concentration.top_filer})`, value: S.exclude_top_filer.mean, ci: S.exclude_top_filer.ci95 },
        ]} />
        <p className="small muted">
          Bars show the average excess return versus SPY; whiskers show 95% intervals. The dartboard picks random stocks from the {S.dartboard.universe_size.toLocaleString()} that
          still trade on Yahoo, so it carries survivorship bias, as does our Congress sample (delisted tickers drop out of both).
        </p>
      </div>

      <h2>A portfolio that copied every purchase</h2>
      <div className="panel">
        <p className="muted small" style={{ marginTop: 0 }}>Every day, hold equal amounts of every copied position that is open (3-month holding period). This accounts for overlapping trades, and it supports risk measures.</p>
        <LineChart ariaLabel="Growth of $1 copying every disclosed purchase versus SPY"
          x={p.equity_curve.map((_: any, k: number) => k)}
          series={[
            { name: "Copy-Congress portfolio", color: "var(--series-stock)", values: p.equity_curve.map((d: any) => d.copy) },
            { name: "SPY", color: "var(--series-spy)", values: p.equity_curve.map((d: any) => d.spy), dashed: true },
          ]}
          xFmt={(k) => p.equity_curve[k]?.d ?? ""} yFmt={(v) => `$${v.toFixed(2)}`} />
        <div className="grid g4" style={{ marginTop: "1rem" }}>
          <div className="tile"><div className="k">Annual return</div><div className="v">{pct(p.copy_cagr)}</div><div className="s">SPY {pct(p.spy_cagr)}</div></div>
          <div className="tile"><div className="k">Volatility</div><div className="v">{(p.copy_vol * 100).toFixed(1)}%</div><div className="s">SPY {(p.spy_vol * 100).toFixed(1)}%</div></div>
          <div className="tile"><div className="k">Max drawdown</div><div className="v">{pct(p.copy_max_drawdown)}</div><div className="s">SPY {pct(p.spy_max_drawdown)}</div></div>
          <div className="tile"><div className="k">Info. ratio</div><div className="v">{p.information_ratio.toFixed(2)}</div><div className="s">t = {p.excess_t_stat.toFixed(2)} · beta {p.beta_vs_spy.toFixed(2)}</div></div>
        </div>
        <p className="small muted">
          This portfolio is gross of trading costs. It ends {p.copy_cagr > p.spy_cagr ? "slightly ahead of" : "behind"} SPY, with {p.copy_vol > p.spy_vol ? "more" : "less"} volatility
          and a {p.copy_max_drawdown < p.spy_max_drawdown ? "deeper" : "shallower"} drawdown.{" "}
          {Math.abs(p.excess_t_stat) < 2 ? "Its t-statistic is below 2, so the gap is within normal noise." : "Its t-statistic is above 2."} The trade-by-trade average
          above weights trades differently. Compare the two before drawing conclusions.
        </p>
      </div>

      <h2>"Pro tips" that didn't survive</h2>
      <p className="muted" style={{ maxWidth: 760 }}>
        It's easy to find a rule that looked great in the past. We looked for patterns in disclosures from 2020–2022 (discovery) and checked whether they held
        in 2023–2026 (hold-out), which we didn't use while looking. Results are 3-month returns vs SPY.
      </p>
      <div className="panel tablewrap" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>Rule</th><th className="num">2020–22</th><th className="num">2023–26</th><th className="num">Hold-out 95% CI</th><th>Verdict</th></tr></thead>
          <tbody>
            {st.subgroups.map((g: any) => (
              <tr key={g.group}>
                <td>{g.group}<div className="small muted">n = {g.discovery.n.toLocaleString()} / {g.holdout.n.toLocaleString()}</div></td>
                <td className="num">{pct(g.discovery.mean, 2)}</td>
                <td className="num">{pct(g.holdout.mean, 2)}</td>
                <td className="num small">{ciTxt(g.holdout)}</td>
                <td>{g.verdict === "holds out-of-sample" ? "✔ " : g.verdict.startsWith("reverses") ? "✘ " : "≈ "}{g.verdict}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">
        {st.subgroups.filter((g: any) => g.verdict.startsWith("reverses")).length} of {st.subgroups.length} rules flip sign out of sample.
        Only these held up: {st.subgroups.filter((g: any) => g.verdict === "holds out-of-sample").map((g: any) => `${g.group} (${pct(g.holdout.mean, 2)})`).join(", ") || "none"}.
        A rule that holds is a lead to investigate, not proof. It was one of {st.subgroups.length} tested, so some will pass by chance.
      </p>

      <h2>Robustness: does the answer depend on our choices?</h2>
      <div className="panel tablewrap" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>Variant</th>{HORIZONS.map((x) => <th key={x} className="num">{HORIZON_LABEL[x]}</th>)}</tr></thead>
          <tbody>
            {[
              ["copy", "Main rule: next-day close, 0.2% cost"],
              ["entry_next_open", "Buy at next-day open instead"],
              ["entry_wait_5_days", "Act a week late (5 trading days)"],
              ["cost_0bps", "No trading cost"],
              ["cost_100bps", "1% trading cost"],
              ["dedupe_ticker_day", "One observation per stock per disclosure day"],
              ["exclude_top_filer", "Drop the most prolific filer"],
              ["exclude_extreme_returns", "Drop moves over ±200% (data-error check)"],
              ["exclude_changed_amendments", "Drop trades later amended"],
            ].map(([k, label]) => (
              <tr key={k}><td>{label}</td>{HORIZONS.map((x) => (
                <td key={x} className="num">{pct(st.horizons[x][k].mean, 2)}{includesZero(st.horizons[x][k]) ? "" : " *"}</td>))}</tr>
            ))}
            <tr><td>Weighted by amount midpoint (an assumption)</td>{HORIZONS.map((x) => <td key={x} className="num">{pct(st.horizons[x].amount_weighted_mean_assumed_midpoint, 2)}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <p className="small muted">* = 95% interval excludes zero. Every variant that is reliably different from zero is <em>negative</em>. Most often that comes from higher trading costs.</p>

      <h2>Year by year ({HORIZON_LABEL[h]})</h2>
      <div className="panel">
        <ZeroBars ariaLabel="Average excess return by disclosure year" fmt={(v) => pct(v, 2)}
          rows={Object.entries(S.by_year).map(([y, s]: [string, any]) => ({ label: y === "2026" ? "2026 (partial)" : y, value: s.mean, ci: s.ci95, note: `n = ${s.n.toLocaleString()}` }))} />
      </div>

      <h2>What's in the data</h2>
      <div className="grid g4">
        <div className="tile"><div className="k">Median delay</div><div className="v">{st.lag.median_days} days</div><div className="s">trade → public; {pct(st.lag.share_late, 0).replace("+", "")} filed after 45 days</div></div>
        <div className="tile"><div className="k">Members</div><div className="v">{st.concentration.members}</div><div className="s">{st.concentration.tickers.toLocaleString()} different stocks</div></div>
        <div className="tile"><div className="k">Top-5 filers</div><div className="v">{pct(st.concentration.top5_share, 0).replace("+", "")}</div><div className="s">of all purchases; {st.concentration.top_filer} alone {pct(st.concentration.top_filer_share, 0).replace("+", "")}</div></div>
        <div className="tile"><div className="k">Owner = member</div><div className="v">{pct(st.owner_mix.self / Object.values<number>(st.owner_mix).reduce((a, b) => a + b, 0), 1).replace("+", "")}</div><div className="s">most buys are in spouse, child or joint accounts, or the owner isn't stated</div></div>
      </div>

      <h3>From raw filings to analysed trades</h3>
      <div className="panel tablewrap" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>Step</th><th className="num">Remaining</th><th>Removed because</th></tr></thead>
          <tbody>
            {wf.map((w, k) => (
              <tr key={k}><td>{w.step}</td><td className="num">{w.remaining.toLocaleString()}</td>
                <td className="small muted">{w.reason ? Object.entries(w.reason).filter(([kk]) => !["stock", "ok", "EQUITY", ""].includes(kk))
                  .map(([kk, v]) => `${kk.replace(/_/g, " ")}: ${(v as number).toLocaleString()}`).join(" · ") : k > 0 ? `${(wf[k - 1].remaining - w.remaining).toLocaleString()} removed` : ""}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="callout" style={{ marginTop: "2rem" }}>
        <strong>What this does and doesn't show.</strong> These are facts about <em>public, delayed</em> disclosures. They say nothing about whether any member
        traded on private information; a profitable trade is not proof of misconduct, and an unprofitable one is not proof of innocence. Human judgment is still
        needed for individual cases. <Link href="/method/">Read the method and validation →</Link>
      </div>
    </div>
  );
}
