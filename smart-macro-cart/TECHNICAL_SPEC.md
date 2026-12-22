# Smart Macro & Calorie Cart
## Technical and product specification · v1.0 · independent prototype

## 1. Product thesis and scope

**Problem hypothesis:** College students who want to order a meal aligned with nutrition targets often cannot confidently tell whether a restaurant dish fits their remaining daily or meal-specific nutrition goals, especially after hostel/mess or home-cooked meals. They must guess portion sizes, compare labels across apps, or manually calculate the fit of a whole cart. This is a hypothesis to validate, not a claim from completed fieldwork.

**Product:** An optional tracking and goal-fit layer inside food discovery and the cart. Students can enter their own goals, log meals from outside the delivery platform, discover matching menu items, choose supported portion changes, and add a complementary item within a calorie ceiling. A nutrition tracker is not a diet prescription or medical tool; weight-loss recommendations are outside the prototype.

**Strategic fit:** Swiggy has existing food delivery, restaurant onboarding, student identity verification and EatRight discovery. The latter already groups nutrition-oriented menu items. The proposed differentiator is *dynamic personal remaining-budget matching*, including outside-food logs and modifier-aware cart composition, rather than another static healthy-food category. Swiggy's Student Rewards Program and published EatRight campus trends establish a relevant student channel, but not proof of this particular unmet need.

Evidence/landscape:
- [Swiggy Student Rewards Program, August 2025](https://blog.swiggy.com/swiggy-catalyst/sign-up-for-the-swiggy-student-rewards-program-with-your-college-id-card-now/)
- [Business Standard, EatRight college ordering trend, November 2026](https://www.business-standard.com/companies/news/swiggy-eatright-college-students-healthy-food-orders-2026-126111300854_1.html)
- [Mifflin et al., resting energy estimation, 1990](https://pubmed.ncbi.nlm.nih.gov/2305711/) (optional adult maintenance calculator; activity factors are illustrative assumptions, not personalized or clinical guidance).

## 2. User journey and product behavior

| Experience | Implementation |
|---|---|
| Set goals | Editable daily kcal, protein, carbs, fat, fiber; meal allocations sum to 100%; optional adult Mifflin–St Jeor resting energy × activity factor, computed client-side. No weight-loss targets. Age range 19–78 reflects the source study population. Goal calculator changes kcal only; macro targets remain user-entered. |
| Track goals | Daily and meal-specific budgets, separate cart reservation. Logged meals reduce remaining; merely adding to cart does not mark food consumed. |
| Outside meals | Manual meal name, meal, five nutrient amounts and local date. Drafts update immediately; explicit batch save persists. |
| Single dish | Available, eligible menu items ordered by deterministic macro-proximity score; search by dish/restaurant/category. |
| Swap | Show merchant-supported lower-calorie modifier options for an item whose standard portion exceeds budget. Only one swap per suggested candidate; the cart supports multiple non-conflicting modifier groups. |
| Cart completion | Reserve current cart, then suggest individual compact add-ons with up to 250 kcal (prototype constant), prioritizing requested incremental protein floor. If no option meets floor, show closest safe result and a reason. |
| Modifiers | Per-serving positive/negative delta and range per add-on; mutually exclusive within one group. Includes half portions, smaller rice portion, less oil, extra sauce. Modifier allergens union with base allergens; cannot remove an allergen by selecting a modifier. |
| Confidence | Exact fixture (synthetic fixed serving), mapped reference estimate, estimated category fallback; all have source and per-nutrient bounds. An uncertain modifier degrades confidence to estimated. Exact-only excludes all non-exact variants. |
| Edge cases | No estimate: omit from scored feed. Unknown ingredient status: fail closed for allergy exclusions. Invalid or over-budget existing cart blocks recommendations until adjusted. Cache expiry: DB fallback or 503; never stale-on-error. |

## 3. Runtime / offline architecture

```
 OFFLINE ONLY (schedule or manual batch)
 Sample restaurant menu JSON ─┐
 Licensed nutrition reference ├── NutritionProvider adapter
                              └── Mapping / serving conversion / bounds
                                       │
                                  atomic snapshot
                                       ▼
                         SQLite: menu_item_nutrition

 ONLINE (never calls external nutrition API or LLM)
 Browser / mobile shell
   ├── tracker, logging, goal editor ──> Node REST API ──> SQLite goals/logs
   └── browse / cart / score ──────────> Node REST API
                                         ├── in-memory TTL menu cache (30 sec)
                                         │     miss/expired → SQLite snapshot
                                         ├── deterministic remaining budgets
                                         ├── hard filters + variant checks
                                         └── linear macro ranking, bounded top K

                                         response = item + score + explanation
```

Runtime local cache key `menu:v1` stores the snapshot, never personal goals/logs. Maximum 128 cache keys, configurable TTL (demo 30 seconds); local read-through, evict expired, no stale-on-error. DB/API unavailable: 503 and retry message. Node uses synchronous SQLite for small demo workloads; move to async database operations and Redis with versioned keys and targeted invalidation for production. Live menu availability should originate from authoritative merchant inventory, with a final checkout recheck. Prototype availability is the cached snapshot flag.

For production, partition by geographic delivery context and merchant/catalog version, cache active candidate sets, then evaluate within the context. Avoid fetching an entire global catalog per request. Cache invalidation on menu/availability changes is preferable to TTL alone; end-to-end network latencies and cache metrics need load testing. No live nutrition adapter is imported by the API.

## 4. Domain and storage contract

See `src/shared/models.ts` for canonical TypeScript types, `src/server/validation.ts` for schema validation, and `data/schema.sql` for DDL. Nutrient values are per restaurant serving, kcal or grams, finite non-negative values; modifier deltas are signed.

| Model | Key fields |
|---|---|
| UserGoal | userId, targets {kcal, protein, carbs, fat, fiber}, allocation {Breakfast, Lunch, Dinner, Snack} fractions |
| DailyLog | id (client UUID), userId, date (YYYY-MM-DD), meal, name, nutrients, source (manual/cart) |
| MenuItemNutrition | item/restaurant IDs, labels, serving, active and restaurantActive, known dietary/allergen flags, nutrition point estimate, min/max bounds, confidence, source, updatedAt, modifiers, price |
| RecommendationQuery | userId, date, meal, scope meal/daily, diets, excluded allergens, exactOnly, mode single/swap/completion, cart, optional proteinFloor/search/limit |
| ScoredDish | item, modifier IDs and labels, effective nutrition vector and bounds, effective confidence, adjusted price, score and badges |
| CartLine | itemId, modifierIds, quantity |
| Remaining | goal, consumed, remaining, mealConsumed, mealRemaining, logs |

SQL tables: menu_item_nutrition (primary ID, status/confidence/source/time plus JSON payload); user_goal (per user, goal JSON and allocation JSON); daily_log (composite PK userId+id for retry-safe upserts; userId/date index); telemetry (non-identifying event and safe payload). JSON is used for compact prototype schema, with SQLite CHECK json_valid for structured fields; RecommendationQuery and ScoredDish are ephemeral DTOs, not persisted. Production may normalize nutrients and validated serving units for indexed queries and operational governance.

## 5. Offline ingestion and cache

The `NutritionProvider.lookup(RawMenu)` interface accepts a serving-specific menu record and returns a point estimate, bounds, confidence and provenance or null. `MockNutritionProvider` uses the explicit fixture values or a precomputed dish-category fallback. The script imports 18 of 19 rows: an intentionally missing/unscorable row is skipped. There are 17 available menus in the initial snapshot (one restaurant inactive). Snapshot replacement is atomic, so removed/unscorable entries do not linger. Re-ingest via `npm run setup`.

Production adapter ideas (not implemented here):
- USDA FoodData Central: map reference food and serving mass. Never assume that a generic Indian recipe is a restaurant's actual dish.
- Licensed commercial nutrition dataset: transform provider-specific units and serving multipliers; store source record ID and licensed fields only.
- Restaurant-declared values with measured portion: promote to exact only after a defined verification procedure.
- Fallback: mapped ingredients/recipe range or bounded conservative estimate; if no defensible range exists, mark unscorable. Never invent allergens from the dish title.
- Respect terms on redistribution, storage, attribution, API quota, permitted use and revocation; verify any MyFitnessPal-style provider has authorized access rather than scraping. Offline ingestion is the only place external keys may exist. Use server-side secret manager/env vars; don't put keys in Vite config, client bundles, commits or fixture JSON.

A serial queue and exponential retry with rate-delay are included (mock only). Configure limits to the contracted quota, preserve Retry-After, retry only transient/429/5xx responses, cap retries, and alert on unresolved records. Implement schema validation, source record IDs, update/version metadata, human review and a confidence calibration pipeline before ingesting real data.

Demo range policy: exact: fixed numbers; mapped: ±12%; estimated: ±25%, outward-rounded. Modifier-specific ranges are explicit. **These widths are invented test parameters, not statistical intervals or validated safety margins.** UI never claims restaurant nutrition or allergens are real; real ranges must be empirically measured. Do not promise allergy-safe meals: restaurant ingredient and cross-contact protocols are prerequisites.

## 6. Deterministic scoring

### Budget computation

For nutrient k and user-selected date:

- D(k) = max(0, daily goal(k) − sum logged nutrient(k)).
- M(k) = max(0, goal(k) × meal allocation − logged meal nutrient(k)).
- Cap(k) = D(k) for daily mode, min(D(k), M(k)) for meal mode.
- Planned cart reservation uses the **upper** kcal/carbs/fat bounds and the **lower** protein/fiber bounds. R(k) = max(0, Cap(k) − reserved cart(k)). This reflects uncertainty; daily consumption logs use their entered point estimates.

For each modifier, add its point delta and corresponding signed minimum/maximum delta to the serving. Aggregate across selected quantity. Price is item price + modifier price changes. Group conflict is rejected. Use non-negative clamping and include point estimate in range.

### Stage 1 — hard filters

1. Exclude unavailable item or restaurant.
2. Exclude variants with upper bound kcal > R(kcal).
3. Exact-only: exclude mapped and estimated variants.
4. Dietary indicators: Veg, Jain; High-Protein uses illustrative dish threshold lower protein ≥20 g; Low-Carb uses upper carbs ≤30 g. These are product filter labels, not dietary prescriptions.
5. Allergen exclusions: known ingredients required and excluded allergens absent from base+modifiers. Restaurant cross-contact remains a separate real-world safety issue.
6. Search term when selected (name, restaurant, category).

If the existing cart is invalid under current restrictions or breaches selected calorie cap, return issue and zero recommendation items. A lack of matches never relaxes allergen, diet or kcal filters. The completion protein floor is deliberately soft; the calorie ceiling and eligibility remain hard.

### Stage 2 — weighted proximity

For k in protein, carbs, fat, fiber:

```
w = { protein: 0.40, carbs: 0.20, fat: 0.20, fiber: 0.20 }
d(k) = candidate(k) - remaining(k)
loss = sum_k [ w(k) × abs(d(k)) / max(remaining(k),1)
                     × (1.5 if d(k)>0 else 1.0) ]
score = 100 / (1 + loss)
```

Protein receives greater weight to reflect the proposed campus use case; carbs, fat and fiber equal weight. The weights are interpretable hypotheses and should be tuned with observed behavior, not treated as clinical optimization. Overshoot penalized 1.5×; bounded denominators avoid division by zero. An exact four-macro fit scores 100. Kcal is a hard eligibility constraint, not a goal to fill and not a rewarded restriction signal.

Completion: accept compact add-ons within min(250 kcal, remaining kcal) and lower-bound protein > 0. Priority group hits incremental floor on lower bound. Within group score = 0.65 × proximity + 35 × min(1, lower protein / max(floor,1)). If no group meets floor, show closest eligible candidates with an explanation. Swaps evaluate permitted lower-kcal individual modifiers of over-budget original dish. No cross-restaurant basket optimizer.

Ranking: deterministic bounded top-K list (K ≤ 25, stable ID and modifier-ID tie breakers); maximum 12 single swap variants/item. Cost is O(n) for fixed K/variant limit, O(K) retained result memory (plus menu map and cache O(n)). No embedding, model inference, combinatorial search, or per-dish provider request. SQL queries are indexed for user/date, and serving data comes from one local fetch per cache refresh.

### Explanation example

"Fits 620 kcal remaining • 38g protein • Within fat target" is generated from deterministic checks. Exact nutrition and bounds available in each item response; confidence shown separately. Fat badge based on upper bound, protein badge on central estimate, completion floor on lower bound. Estimated range is illustrative.

## 7. REST API contract

Base URL: `http://127.0.0.1:3001/api`. JSON request/response; demo IDs are unrestricted to local mock use, do not expose this API publicly.

| Method/path | Contract |
|---|---|
| GET /health | OK and scorable menu row count |
| GET /goals/remaining?userId=demo&date=2026-12-22 | Return persisted UserGoal + DailyLog[] + consumed/remaining + per-meal values |
| PUT /goals | UserGoal; validate finite non-negative macros, kcal positive, allocations total 1 |
| POST /logs/batch | {logs: DailyLog[]} (1–100). Atomic idempotent batch upsert; returns persisted count. |
| GET /menu | Local cache snapshot; restricted availability and recommendations enforced at score time |
| POST /recommendations/score | RecommendationQuery + optional pendingLogs (same user + date). Draft logs merged by ID for preview without writing to DB. Returns RecommendationResponse. |
| POST /telemetry | Allowlisted event, optional mode/count; 202 accepted; no personal health goals, allergen selections or body measurements |

Example:

```json
{
  "userId": "demo",
  "date": "2026-12-22",
  "meal": "Lunch",
  "scope": "meal",
  "diets": ["Veg"],
  "excludeAllergens": ["peanut"],
  "exactOnly": false,
  "mode": "single",
  "cart": [],
  "limit": 12
}
```

Response shape:

```ts
{
  items: ScoredDish[],
  remaining: Macros,
  cart: { nutrients: Macros, bounds: { min: Macros, max: Macros }, price: number },
  issue?: string,
  coverage: { menuItems: number, exact: number, mapped: number, estimated: number }
}
```

400 invalid fields, dates, conflicting modifier, unknown cart item, or invalid draft ownership. 404 unknown endpoint. 503 local data unavailable. Zero matches is 200 with issue and empty items. Browser debounces recommendation requests (180 ms) and aborts stale requests. Manual drafts are merged for preview and batched explicitly by Save; no per-keystroke writes. Batch requests are capped and idempotent; client drafts are in memory until saved. Runtime validation rejects negative or nonfinite macros and invalid quantities.

## 8. UI modules and integration

React Web (responsive mobile/web): App shell, DayTracker/Progress, FilterBar, DishCard, Cart, LogEditor and GoalEditor. Components use shared DTOs and an API wrapper, so the scoring/backend can integrate into an existing delivery mobile shell. Native React Native UI is not supplied; a native shell can consume the same REST contracts and reuse shared TypeScript models/scoring. All figures are synthetic; no proprietary app assets/interface copied.

Production: opt-in entry ("Fit to my goals") from current discovery or EatRight. Separate goal data from recommendation analytics; obtain consent and allow export/erase. Authenticate user ID server-side; use authorization, request quotas, encryption, provenance permissions, revocation and retention policies. Do not expose sensitive logs or clinical/allergy claims. Provide accessible, nonjudgmental UI (avoid guilt language, calorie restriction streaks, punitive notifications). Handle under-age/medical contexts through appropriate safety review; not a medical or diet-planning service.

## 9. Campus validation, pilot and business impact

**Not yet validated on campus.** Proposed plan for competition evidence:
- Interview 15–20 students across hostel/mess, commuters, sports clubs and general student groups. Ask for concrete recent ordering decisions, current workaround, time spent deciding, reasons for abandoning healthy-order searches. Avoid collecting body measurements or medical data.
- Survey 60–100 students about last-week unmet needs, price sensitivity and difficulty estimating menu nutrition. Do not lead respondents toward the solution.
- Observe 10–15 consented prototype sessions against standard menu browsing. Tasks: find a dish within mock targets, add protein after a cart, log a mess meal. Measure task completion, time, confidence, error rates and willingness to return.
- Validate merchant readiness with 5–10 campus-adjacent restaurants: stable serving weights, ingredient sheets, supported modifications, margins. Only verified/appropriately mapped restaurant listings qualify for real pilot.
- Four-week opt-in pilot at 2–3 campuses with 10–15 restaurant partners each, restricted menu cohort. Compare to matched control / A-B baseline, track net contribution (not just order count). Prefer students who explicitly choose nutrition-friendly discovery. Make rollout contingent on adequate coverage and trust.

Illustrative success criteria (targets for testing, not forecast or observed data):
- ≥70% completion of prototype matching task by participants.
- ≥10% reduction in median time to find an acceptable dish.
- Positive incremental conversion / repeat order rate, compare exposed and eligible non-exposed users.
- No increase in nutrition-related complaint/refund rate beyond pre-agreed safety thresholds; track data quality.
- Contribution-positive incremental orders after partner/data-verification/support costs.

Business model: no new monetization type needed for MVP. Better discovery conversion, repeat engagement, reduced abandoned carts and optional add-on attachment may create incremental marketplace commission contribution. No blanket discounts needed. Test for cannibalization of existing EatRight/orders, margin effects of lighter portions and merchant operational workload.

Illustrative calculation (not Swiggy's internal economics): 1,000 eligible student sessions/week × 5 percentage-point incremental conversion = 50 incremental orders. If AOV ₹200 and net variable contribution per incremental order ₹20 after existing order variable costs, contribution = ₹1,000/week before additional nutrition coverage, ops and fixed development costs. Scale only if measured increment exceeds additional costs.

## 10. Engineering hygiene, risks, telemetry

| Risk | Mitigation before real rollout |
|---|---|
| Nutrition API licensing / quotas | Licensed sources and offline-only API secrets, rate limit, retry backoff, approved storage/attribution, review redistribution terms |
| Restaurant portion drift | Serving data verification, calibration weights, dated provenance, conservative uncertainty, merchant re-audit and correction workflow |
| Cold-start menu coverage | Start with high repeat-order dishes; show coverage status, unavailable items stay outside recommendation results, backfill high-demand menus |
| Allergy/cross-contact | Mandatory reliable ingredient and cross-contact checks; fail closed unknown, no automatic filter relaxation, clear warning, no claim of guaranteed safety |
| Incorrect user goals | User-controlled, reversible inputs; no deficit prescription, no coercive/gamified restriction; appropriate nutrition/safety review |
| Unauthorized health data | Demo is localhost-only, test data only. Production requires authentication, authorization, consent, encryption, delete/export, minimal retention |
| Operational drift / stale inventory | Short TTL, version/invalidate by menu changes, validate prices and inventory at checkout |
| Cost/latency | Cache-hit ratio and p95 score time, bound candidate set and K, cap request sizes, batch ingestion, no runtime external nutrition/AI call |

Implemented non-identifying demo telemetry: macro_cart_open, recommendation_viewed, no_match, dish_added, swap_applied, completion_added, manual_log_saved, goal_saved, cart_logged. The view event is deduplicated by consecutive meal/mode/result-state; count only, no nutrition payload. Production add consenting experiment cohort, session ID, impression and actual checkout/order-confirmed events using pseudonymous identifiers with approved retention. Metrics: feature adoption = unique opened / eligible exposed, recommendation-to-add, add-on attach, conversion lift, no-match rate, verified coverage, 7-/30-day repeat-order rate (cohort users placing a subsequent completed order / first-order users), cancellation/refund and nutrition corrections. Actual orders/reorders are not implemented in demo, so there are no fabricated adoption metrics.

## 11. Testing and known limits

Run the documented setup and tests. Unit coverage includes under-target, exact fit, kcal ceiling using bounds, allergens/diet, missing fallback, verified-only, modifier uncertainty and group conflicts, cart-completion floor and safe relaxation, daily vs meal cap, invalid cart, cache expiry/DB failure, SQLite batch idempotency. HTTP smoke test exercises real API endpoints and draft preview behavior, and TypeScript/Vite build verifies compile/linking.

Limits: 19 synthetic raw fixtures, static merchant/restaurant availability, no external provider integration, no lab verified nutrition, no order/fulfillment/payment system, no production auth/Redis, no full accessibility or penetration audit, no actual campus research. Matching is bounded local computation, not clinical meal planning. The demo uses single-user local storage and does not optimize complete multi-dish combinations; it suggests one candidate/add-on at a time. UI logs only reflect explicitly entered or marked-eaten meals and may omit other consumption. Preset assumptions, scoring weights, thresholds, and uncertainty margins require validation.
