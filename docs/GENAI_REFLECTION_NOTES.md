# GenAI build log: shared notes for individual reflections

These are **facts from the build** to draw on. Each student must write their own reflection: what *you*
contributed, which tools you chose, and your view. Don't copy this file.

## Tool used for the build
Claude Code (AI coding agent) built the data pipeline, validation, and Next.js app from the assignment PDF and team direction.
The team chose the user, the research question and the game concept ("Follow the Floor"), and asked for every rubric item to be covered.

## Where the AI got things wrong, and how each was caught
| Problem | How it surfaced | Fix / human judgment |
|---|---|---|
| The source-check compared amounts as `"1,001.0"` (float formatting), so every amount "failed" | All 11 partial matches failed on the amount only, which was suspicious | Cast to int. **Lesson:** a 0% match rate is more likely a bug than bad data |
| Scanned PDFs OCR'd as gibberish | Every OCR match was 0% | Pages were sideways; added automatic rotation (the dataset's methodology mentions rotated pages) |
| OCR still can't verify handwritten scans | Even rotated, dates and amounts weren't found | Judgment call: report it honestly and send those cases to human review instead of over-claiming |
| **Recycled tickers**: "BK" and "FI" showed no price data; "RBC" filings said *Regal Beloit* but Yahoo has *RBC Bearings* | Spotted BNY Mellon in the "delisted" list, though it still exists | Added a fuzzy company-name check and dropped mismatches. An AI-written pipeline would have silently priced the wrong company |
| One member (Ro Khanna) appeared on 23 of 40 sampled cards | Looking at who was in the validation sample | Found he files 42% of trades. Added a per-member card cap and "without top filer" / "equal weight per member" analyses |
| A regex to drop options matched "Callaway" (contains "call") | Code review before running | Added word boundaries |
| A "fund" regex would have excluded stocks like *Northern Trust Corp* | Design review | Narrowed the regex and relied on Yahoo's instrument type instead |
| Hard-coded claims in the app text could go stale ("ends ahead of SPY…") | Reviewing the Truth page wording | Made the sentences depend on the data |
| A doc claimed 22 changed amendments; the real number was 38 | Cross-checked every number in the docs against the outputs | Fixed. **Always verify AI-written numbers against the data** |
| The sandbox blocked Hugging Face, Yahoo and others at first | First download attempt failed | Network allowlist set up with the user's approval |

## Decisions that needed human (financial) judgment
* Entry rule (next-day close after filing, not trade date); holding periods; the 0.2% cost.
* Using the **first-disclosed** amendment version (point-in-time) rather than the "corrected" latest version.
* Not treating the amount range midpoint as truth; equal $1,000 per copy.
* Excluding options rather than pricing them as stock.
* Not using *current* committee assignments for past trades.
* Interpreting a passing subgroup (1 of 14) as a lead, not a discovery (multiple testing).
* Framing: never presenting results as evidence of misconduct; adding the 5 U.S.C. 13107(c) non-commercial notice.

## Prompts and instructions that worked well
* Giving the AI the whole assignment PDF and saying "make sure it fits every piece of the rubric".
* Asking for a **simple, single-user, gamified** product (it narrowed scope fast).
* Asking it to *show* results before moving on (it found the concentration and recycled-ticker problems by inspecting outputs).

## Questions to answer in your own reflection
What did *you* own? Which of the issues above would you have missed? Which design choice would you defend
in Q&A? How has this changed your view of building financial tools with GenAI (speed vs. silent data errors)?
