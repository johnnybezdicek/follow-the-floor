"use client";
import { pct, useJson } from "@/lib/game";

const DICT: [string, string, string][] = [
  ["member", "political_trade_events.displayName", "Member of Congress who FILED the report (matched by Bioguide ID)."],
  ["owner", "political_trade_events.owner", "Who owns the asset: self, spouse, dependent_child, joint, or not_indicated. not_indicated is kept as-is, never assumed to be the member."],
  ["party / state / district", "congress-legislators terms", "Party and seat on the transaction date (the term covering that date), matched by Bioguide ID, never by name."],
  ["ticker", "events.ticker → Yahoo symbol", "Disclosed or publisher-resolved ticker, normalised for Yahoo (BRK.B → BRK-B). Missing tickers stay missing and are excluded."],
  ["company", "Yahoo longName / assetDescription", "Display name of the security."],
  ["amountLow / amountHigh", "events.amountLow/High", "The disclosed RANGE. Never treated as an exact amount. A midpoint is only used in one labelled sensitivity test."],
  ["tradeDate", "events.transactionDate (first version)", "When the trade happened according to the filing."],
  ["disclosureDate", "events.firstAvailableAt (US/Eastern date)", "The day the filing became public. This is the information boundary."],
  ["entryDate", "computed", "First trading day AFTER disclosureDate. A copier buys at that day's close."],
  ["lagDays", "disclosureDate − tradeDate", "Calendar days the public waited. Over 45 days is flagged as late (the STOCK Act deadline)."],
  ["movedSinceTrade", "Yahoo adjusted close", "Stock return from the trade date to the disclosure date, known at decision time."],
  ["othersBought30d", "computed, point-in-time", "Number of OTHER members whose purchase of the same ticker was disclosed in the prior 30 days."],
  ["returns[h].stock / spy", "Yahoo adjusted close", "Total return (splits and dividends) from entry to entry + 21/63/126 trading days."],
  ["returns[h].excess", "stock − spy − 0.2%", "The game's score: return vs SPY after a 0.2% round-trip cost."],
  ["returns[h].member", "computed", "Same holding period starting at the trade date (hypothetical; shows the cost of the delay)."],
  ["amended / amendmentChanged", "events.version", "The trade was later amended (and whether the ticker, amount, date or action changed). Cards always show the FIRST public version."],
  ["sourceUrl", "events.sourceUrl", "Link to the original House Clerk PDF or Senate eFD report."],
];

export default function Method() {
  const { data: man } = useJson<any>("manifest.json");
  const { data: val } = useJson<any>("validation.json");
  const { data: st } = useJson<any>("stats.json");
  return (
    <div className="wrap narrow" style={{ paddingTop: "2rem" }}>
      <div className="kicker">How it works</div>
      <h1>Method, data and validation</h1>

      <h2>Who it's for, and the question</h2>
      <p><strong>User:</strong> an everyday individual investor who has seen "just copy Congress's trades" posts on social media or in apps.</p>
      <p><strong>Question:</strong> <em>If I copy a congressional stock purchase as soon as it is publicly disclosed, do I beat simply holding the S&amp;P 500?</em></p>
      <p><strong>Why it's more than a trade tracker:</strong> trackers list trades and often show returns from the <em>trade</em> date, which the public could never get.
        This tool puts you on the <em>disclosure</em> date. It scores your decision against an index fund and a coin-flipper, and it shows the large-sample evidence
        with baselines, hold-out tests and links to every source filing.</p>

      <h2>Data sources</h2>
      <div className="panel tablewrap" style={{ padding: 0 }}>
        <table>
          <tbody>
            <tr><th>Disclosures</th><td>Hugging Face <code>austin-starks/congressional-stock-trades</code>{man && <> · revision <code>{man.revision.slice(0, 10)}</code> (updated {man.revisionLastModified?.slice(0, 10)}) · downloaded {man.downloadedAt?.slice(0, 10)}</>}<br />
              <span className="small muted">Tables: <b>political_trade_events</b> (unit of analysis: one row per trade, versions for amendments), <b>political_trades</b> (filing and notification dates, ticker-resolution status; joined 1:1 on source row), <b>political_filings</b> (extraction method, hand corrections). Years 2019–2026.</span></td></tr>
            <tr><th>Members</th><td>unitedstates/congress-legislators (current + historical): party, state and district on the trade date, by Bioguide ID.</td></tr>
            <tr><th>Prices</th><td>Yahoo Finance daily chart API, adjusted close (total return){man?.priceSource && <> · {man.priceSource.symbols_ok.toLocaleString()} of {man.priceSource.symbols_requested.toLocaleString()} symbols found · prices through {man.priceSource.latest_price_date}</>}. Yahoo's instrument type is used to drop ETFs and funds.</td></tr>
            <tr><th>Benchmark</th><td>SPY (SPDR S&amp;P 500 ETF), adjusted close, on the same entry and exit days.</td></tr>
          </tbody>
        </table>
      </div>
      {man?.publisherSnapshot && <p className="small muted">The publisher's own audit {man.publisherSnapshot.auditPassed ? "passed" : "did not pass"} for this snapshot. We still ran our own checks (below), because the publisher's audit status does not replace them.</p>}

      <h2>The simulated investor</h2>
      <ul>
        <li><b>Information:</b> only the first public version of each trade, available at the end of the filing day (the dataset's <code>availableAt</code>). Later amendments are never used for an earlier decision.</li>
        <li><b>Entry:</b> close of the first trading day after the disclosure date. <b>Exit:</b> 21, 63 or 126 trading days later (about 1, 3 or 6 months).</li>
        <li><b>Benchmark and costs:</b> SPY over the same days. A 0.2% round-trip cost is charged on each copy. Equal $1,000 per copied card; amount ranges do not set the position size.</li>
        <li><b>Assets:</b> common stocks and ADRs only. Options, bonds, funds, private stock and crypto are removed, because stock returns are not option returns.</li>
        <li><b>Statistics:</b> mean, median and hit rate, with 95% intervals from a block bootstrap by disclosure month (1,000 resamples). A calendar-time portfolio adds volatility, drawdown, beta and the information ratio.</li>
        <li><b>Baselines:</b> SPY (0 by construction); a dartboard (random stocks, same dates, 200 runs); the member's own trade date; and disclosed <em>sales</em>.</li>
        <li><b>Hold-out:</b> subgroup "tips" were found on 2020–2022 disclosures and judged only on 2023–2026 disclosures.</li>
      </ul>

      <h2>Cleaning rules</h2>
      <ul>
        <li>Unit = <code>eventId</code>. Repeated reports are already folded into one event by the publisher. Amendments create versions, and we keep the first-disclosed version and flag later changes.</li>
        <li>Separate trades that look identical (same member, stock, day and amount) come from distinct filing rows and are kept. The validation checks they are not double-counted rows.</li>
        <li>Tickers get recycled (RBC was Regal Beloit and is now RBC Bearings). We fuzzy-match the company named in the filing against Yahoo's current company for that ticker, and drop clear mismatches.</li>
        <li>Filer and owner are separate fields. Missing owner, ticker or amount is never filled with zero or "self".</li>
        <li>Every excluded record has a reason code. See the waterfall on <a href="/truth/">The Truth</a>.</li>
      </ul>

      <h2>Data dictionary (game card fields)</h2>
      <div className="panel tablewrap" style={{ padding: 0 }}>
        <table>
          <thead><tr><th>Field</th><th>Source</th><th>Meaning</th></tr></thead>
          <tbody>{DICT.map(([a, b, c]) => <tr key={a}><td><code>{a}</code></td><td className="small">{b}</td><td className="small">{c}</td></tr>)}</tbody>
        </table>
      </div>

      <h2>Validation</h2>
      {val ? (
        <>
          <h3>Automated integrity tests ({val.integrity_tests.filter((t: any) => t.passed).length}/{val.integrity_tests.length} passed)</h3>
          <div className="panel tablewrap" style={{ padding: 0 }}>
            <table><tbody>{val.integrity_tests.map((t: any) => (
              <tr key={t.test}><td>{t.passed ? "✅" : "❌"}</td><td><b>{t.test}</b><div className="small muted">{t.detail}</div></td></tr>
            ))}</tbody></table>
          </div>
          {val.source_check && (
            <>
              <h3>Checked against the original filings</h3>
              <p>We re-downloaded a random sample of {val.source_check.sampled} original House PDFs behind our cards (plus every amended card) and searched them for our ticker, trade date and amount.</p>
              <div className="panel tablewrap" style={{ padding: 0 }}>
                <table>
                  <thead><tr><th>PDF type</th><th className="num">n</th><th className="num">Ticker/name</th><th className="num">Date</th><th className="num">Amount</th><th className="num">All three</th></tr></thead>
                  <tbody>{Object.entries(val.source_check.by_method).map(([k, v]: [string, any]) => (
                    <tr key={k}><td>{k === "text_layer" ? "Electronic (text)" : "Scanned/fax (OCR)"}</td><td className="num">{v.n}</td>
                      <td className="num">{pct(v.ticker_or_name, 0).replace("+", "")}</td><td className="num">{pct(v.date, 0).replace("+", "")}</td>
                      <td className="num">{pct(v.amount, 0).replace("+", "")}</td><td className="num">{pct(v.all_three, 0).replace("+", "")}</td></tr>
                  ))}</tbody>
                </table>
              </div>
              <p className="small muted">Electronic filings matched on every field. Scanned paper filings, mostly handwritten and often sideways, defeat OCR, so a low OCR match rate
                means "the machine can't read it", not "the data is wrong". Every unconfirmed case goes to a manual review checklist (<code>validation/manual_review_checklist.csv</code>),
                together with a random sample of Senate reports, for a teammate to check by hand.</p>
            </>
          )}
          <h3>Hard cases we looked at</h3>
          <ul className="small">
            <li>{val.hard_cases.amendments_changed} amendments changed a trade's ticker, amount, date or action (<code>hard_case_amendments.csv</code>). The game keeps the original; a sensitivity test drops them.</li>
            <li>{val.hard_cases.extreme_return_rows} purchases moved more than ±200% (<code>hard_case_extreme_returns.csv</code>). They are kept in the stats, tested in a sensitivity check, and excluded from cards.</li>
            <li>{val.hard_cases.purchases_lost_to_missing_prices.toLocaleString()} stock purchases were lost because Yahoo no longer lists the ticker (delisted or acquired). This is survivorship bias. The full list is in <code>unmatched_tickers.csv</code>.</li>
            <li>{pct(val.hard_cases.owner_not_indicated_share, 0).replace("+", "")} of analysed purchases have no owner stated. {val.hard_cases.hand_corrected_filing_rows.toLocaleString()} come from filings the publisher read or corrected by hand.</li>
          </ul>
        </>
      ) : <p className="muted">Loading validation…</p>}

      <h2>Limitations and where judgment is needed</h2>
      <ul>
        <li>Disclosure time is the end of the filing day. True publication time during the day is unknown, so we assume the next day's close.</li>
        <li>Delisted stocks are missing (survivorship bias). This likely makes both the Congress and dartboard results look better than reality.</li>
        <li>{st ? <>One member ({st.concentration.top_filer}) files {pct(st.concentration.top_filer_share, 0).replace("+", "")} of the analysed purchases. We report a version without them and a version that weights members equally.</> : "A few prolific filers dominate the sample."}</li>
        <li>Current committee assignments are <em>not</em> used, because current membership doesn't establish past membership.</li>
        <li>Amounts are ranges. The game gives every copy the same $1,000.</li>
        <li>A result about delayed, public data says nothing about whether any member had private information.</li>
      </ul>

      <h2>Reproduce it</h2>
      <pre className="panel small" style={{ overflowX: "auto" }}>{`pip install -r requirements.txt
python run_pipeline.py                 # pinned snapshot
python run_pipeline.py --revision latest --horizon 6m --cost 0.005
cd web && npm install && npm run dev`}</pre>
    </div>
  );
}
