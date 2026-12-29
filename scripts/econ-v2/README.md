# Economy V2 matrix simulator (scripts/econ-v2)

Independent, repeatable economy test: whole dynasties played in bulk through the game engine (never the browser),
with the same seeds on any tree, so a "before" and an "after" run can be compared row by row.

Files
- `bot.ts`: one dynasty (`playDynasty`), the routes, the bot policy, the per-generation row.
- `sim.ts`: the matrix runner (sharded, resumable, one JSON line per dynasty), `check` and `one`.
- `report.ts`: merge shards → `rows.csv`, `dynasties.csv`, `all.jsonl`, `series.json`, `tables.md`; `compare` mode.
- `charts.py`: PNG charts from `series.json` (matplotlib); `charts.py abc` draws A/B/C medians side by side.
- `policy.ts` (V2.1): the bot's decision policies (POLICY / POLICIES), see below.
- `scenarios.ts` (V2.1): focused tests (payment capacity by income source, two family loans, unemployment and
  re-employment, personal bankruptcy and recovery, business hand-over, old save loading).
- `run-abc.sh` (V2.1): one tree's whole measurement (copies the harness onto the tree; matrix, validation, policies,
  scenarios, extra scripts, report), resumable, with SHARDS; see its header for the stages, env and runtime.
- Test: `tests/econ-v2-sim.test.ts` (1 route, 1 seed, 2 generations; fields, ledger and determinism; < 60 s).

## Commands

```bash
# one dynasty, printed (SIM_DEBUG=1 prints every bot decision)
npx vite-node scripts/econ-v2/sim.ts one doctor real normal middle tr 0
# determinism (2 dynasties played twice) and ledger reconciliation
npx vite-node scripts/econ-v2/sim.ts check
# the full TR matrix: 17 routes x 3 styles x 3 classes x 20 seeds x 2 modes x 10 generations, 3 shards side by side
for i in 0 1 2; do SHARD=$i/3 SEEDS=20 COUNTRIES=tr nice -n 10 npx vite-node scripts/econ-v2/sim.ts run out/tr & done; wait
# country validation: all routes x normal x middle x 20 seeds x 2 modes, US and DE
for i in 0 1 2; do SHARD=$i/3 SEEDS=20 COUNTRIES=us,de STYLES=normal CLASSES=middle nice -n 10 npx vite-node scripts/econ-v2/sim.ts run out/val & done; wait
# tables, CSV, series; charts
npx vite-node scripts/econ-v2/report.ts out/report out/tr out/val
python3 -I scripts/econ-v2/charts.py out/report/series.json out/report/grafikler tr
# before vs after (same seeds; only dynasties present in both are compared)
npx vite-node scripts/econ-v2/report.ts compare out/ONCE-SONRA.md <before shard dir or all.jsonl> <after shard dir or all.jsonl>
```

Env knobs (comma lists): `SEEDS` (count, default 20), `ROUTES`, `STYLES`, `CLASSES`, `MODES` (controlled,real),
`COUNTRIES` (default tr), `GENS` (default 10), `SHARD=i/n`. The matrix order puts the seed index outermost (after the
country), so a run stopped early still covers the whole design with fewer seeds. A shard file is appended after every
dynasty; rerunning the same command resumes where it stopped.

## Running on another tree (the "after" measurement)

```bash
cp -r <this worktree>/scripts/econ-v2 <after worktree>/scripts/
cp <this worktree>/tests/econ-v2-sim.test.ts <after worktree>/tests/     # optional
cd <after worktree> && npx vite-node scripts/econ-v2/sim.ts check        # must print determinism OK
# then the same run commands as above into a new out dir, and `report.ts compare` against the before shards
```

The sim only uses public engine entry points (newGame, ageUp, choose, doActivity, passTorch, continueAsChild,
setLifestyle, makeCtx, heirOptions, torchHeirs) and a few long-lived content helpers (job board jobListing/applyToJob,
jobGaps, side business sideBiz/saleValue, homeEquity, mortgagePayoff). If a later tree renames one of them, fix the
import in `bot.ts` only; never change the seeds or the policy between the two runs.

## Design

Seeds. Game seed = FNV-1a hash of `route|style|class|index` (never of mode, country or anything that can change).
Bot RNG = hash of `bot|seed|mode`. Gender = seed parity. Name Ada Deniz; city TR Mersin, US Austin, DE Leipzig.

Routes (17) and their target job: doctor, nurse, police, engineer (software engineer, software pilot interview),
teacher, lawyer, barista, mechanic, farmer, artist (painter), boxer (fight career), athlete (footballer);
smallbiz (base side business run full-time: works only until the business is founded, then never holds a job);
jobbiz (teacher + side business: sb_start/sb_grow/sb_push every year); unemployed (never keeps a job: turns down
the job board, quits what an event hands over); jobhopper (quits every 2-4 years and takes another job);
property (teacher + Property pack: `prop_listings` every year from 22, takes every purchase it can, keeps it).

Modes.
- controlled: the target job is given at 24 with `setJob` (education and major forced), and given back the next year
  if lost before 60. Boxer/footballer get the sports career at 24 once (an heir only if under 34); after it ends they look for work like the real
  bot. Job-hopper: a rotation of non-degree jobs (retail, chef, sales, mechanic, call centre, warehouse, electrician,
  barista), switched every 2-4 years without a gap.
- real: the bot follows the game's rules. School: studies every year when the target needs a degree; after high
  school goes to university (TR: YKS with dershane, tercih: the target major at a state university, then a private
  (vakıf) place, then a retake (max 3 tries), then any major; elsewhere the major event picks the target major).
  Adult: fixes what blocks the target (TR police school PMYO, KPSS, health via fitness, back to university up to 30),
  applies on the job board for the target when it qualifies; a jobless adult with the target out of reach takes the
  opening with the best pay × shown odds (from 23 for degree targets and the footballer, 26 for the boxer).
  Footballer: fitness from 12, open trials every year 16-22, signs with scouts. Boxer: fight gym and amateur
  tournaments from 12, commits to the amateur circuit, turns pro, a hard camp every year, hangs up the gloves at 36
  or health < 35 (the engine's own fight nights, ranks, injuries and retirement event). Retirement: the real
  `base.retirement` event (the bot answers "retire").
- Both: one random activity a year (route decisions, moving country, crime, selling the home and the lottery
  excluded), `work_hard` when employed, the practice-path work and review for mechanic / baker / hairdresser /
  software engineer (engine/career-progress.ts: applyCareerAction + requestCareerPromotion, as the career panel does), a doctor visit under health 40, family building (dates when single 20-45,
  proposes, tries for up to two children), lifestyle fixed per dynasty. Other events: seeded random answers (a few
  life-stage events have fixed answers, see `PREFER` in bot.ts).

Generations. Hand-over at 65 when an adult child or grandchild exists (the closest one), otherwise played to death;
at a death the heir is the named heir, else the closest child, else the first option the game offers. Each heir keeps
the family route and lifestyle. In real mode an adult heir keeps the job the game gave them and only switches to the
target when it qualifies (so later generations of degree routes rarely hold the target job: a real rule).
Lineage end: `complete` (10 generations), `no_heir`, `heir_refused`, `stuck`, `error:*`.

Start class (generation 1 only, at 18; same as scripts/econ-sim.ts): poor = a year of living costs in debt, no parents
covering an overdraft, smarts capped at 35; middle = as the game starts; rich = 20 years of living costs in the bank
and an owned flat.

Row per generation (`GenRow` in bot.ts): ids; ages; end cause; start/end cash; start/end net worth (end = closeLife's
netWorth = cash + home equity + packNetWorth); ledger totals over the life; inheritance (net worth right after the
take-over minus the heir's own savings) and its cash part; home value/equity/mortgage; side business sale value
(`bizValue`; on the before tree it is already inside packNetWorth through the base pack's estate worth); packNetWorth;
owned things (`thingsValue`: gold, art, collections, boats; also inside packNetWorth); ledger totals per category
(`cats`, JSON only); debt (negative cash + mortgage payoff);
adult/unemployed/job years; years with negative cash / negative net worth (year-end, 18+); bankruptcy counters from
`p.ext.econ` (null when the field does not exist, as on main); sim-derived insolvency episodes (net worth below minus
one year of living costs) and years to recover to zero; social class at start and end; target job reached, peak rung,
top rung reached; final job; country cost of living, currency rate and wage factor.

Income and expense. The cash ledger (src/engine/cash-ledger.ts) keeps 12 years, so the bot keeps a reference to every
year object it sees (after each year turn and before each hand-over) and sums credits and debits at the end of the
life. The heir's first-year transfers (inheritance, family, inheritedDebt) are counted as inheritance, not income.
Reconciliation: for every year opening + credits + debits must equal closing, and each year must open where the
previous one closed; mismatches are counted per row (`ledgerMismatch`). The `unlabelled` column is cash the ledger
could only file as "other".

Social class: net worth / country costOfLiving (years of living costs): borclu < 0, yoksul 0-2, isci 2-8,
orta 8-25, ust 25-80, zengin > 80. Scale-free, so it works in every country.

Money in the tables: local currency (game money × currency rate; TL for TR). Country validation also shows net worth
in years of living costs.

## V2.1 additions (2026-12-17)

Policies (`POLICIES=cautious,manager,...` or `POLICY=x`; default `random` = the V2 bot, bit for bit: verified on 4
dynasties against the V2 bot): random, cautious, balanced, risky, financing (always funds a gap, takes loans), waiter
(waits / defers / keeps), career (studies, career course / network / mentor every year, no business), manager (buys or
opens the shop, runs it every year by its own numbers, grows and pushes, funds gaps sensibly). A policy only answers
decisions (and the two yearly-action policies add actions); the game seed is the same for every policy, so policies are
paired. The policy goes into the dynasty key only when it is not random (old result files keep their keys). GAP, FORK
and EDU_BOT still work and win over the policy.

Poor class: money only by default (a year of living costs in debt, no parents covering it). `POOR=smarts` brings back
the V2 rule (smarts capped at 35 at 18, which shut medicine and law). Results carry `poorRule`.

New row fields: `policy`, `mainJob` (full-time job held most adult years), `jobsHeld`, `targetYears`,
`bankruptRecovered`; `bankruptcies` is 0 (not null) on trees that have the econ record; `engInsolv*` and the
`biz*` history counters are absent on trees without them (old main), so the report says "ölçülemez" instead of 0.
Results carry `harness` (v21.1).

Report: separate outcome categories with n/denominator (negative cash, negative net worth, engine insolvency, personal
bankruptcy, recovery from it, business loss years, voluntary closure, sale, forced liquidation, heirless lineages,
target job not reached, sim-defined heavy debt); real mode target job vs job actually worked, first generation apart
from heirs (adult heirs bring NPC-random education); payment capacity by main income source; policy tables;
`compare` is paired (only starts played without error in both; per generation only pairs that reached it);
`abc <out.md> <A> <B> <C> [names]` is the three-way paired comparison (each argument a comma list of dirs).
