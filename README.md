# Fairground

A realtime, **provably-fair** betting platform built as a full-stack showcase, weighted toward
backend engineering and game logic. **Play money only** — no payments, deposits or withdrawals.

- **Surge**: a multiplayer *crash* game. One shared round runs on a queue-driven server clock;
  players cash out before the curve crashes.
- **Dice**: an instant over/under game with commit–reveal seeds.

```
docker compose up        # → http://localhost:5173   (API on :4000)
```

Demo logins: `alice / password123`, `bob / password123`, `admin / admin12345`.

**Demo video:** [docs/media/demo.mp4](docs/media/demo.mp4) — a 37-second walkthrough: a live Surge round with other players betting, a manual cash-out, the crash, in-browser verification of that round, and a few dice rolls.

---

## What's interesting here

| Area | What it shows |
|---|---|
| **Round engine** | A separate worker process moves each Surge round `betting → running → crashed` with **BullMQ delayed jobs**. Transitions are idempotent SQL (`UPDATE … WHERE status = …`), job IDs are deterministic, and a reconciler re-derives the next job from the database on boot and every 5 s — kill the worker mid-round and it recovers. |
| **Realtime** | The worker holds no sockets. It publishes through `@socket.io/redis-emitter`; the API's socket.io **Redis adapter** fans out to browsers. The server never streams ticks: clients animate the curve from `startedAt` plus a server-clock offset. |
| **Money safety** | Balances are `BIGINT` minor units with `CHECK (balance >= 0)`. A debit is one conditional `UPDATE … WHERE balance >= $amount`, so 20 concurrent 10.00 bets against 50.00 succeed **exactly** 5 times (tested). Every change writes an append-only ledger row in the same transaction; `SUM(ledger) = balance` is asserted in tests. Payout maths uses `BigInt`. |
| **Cash-out race** | Cash-out multipliers come from *server* time. Cash-out takes `FOR SHARE` on the round row and end-round takes `FOR UPDATE`, so they serialise; a late cash-out is rejected without revealing the crash point. Auto cash-outs are settled by delayed jobs *and* re-checked at crash time, so correctness never depends on job timing. |
| **Provable fairness** | A SHA-256 **hash chain** commits to every future Surge result before round one; dice uses per-player commit–reveal with client seeds and nonces. The maths lives in `packages/fairness` and runs **unchanged in the browser verifier**. |
| **Ajv everywhere** | Env config at boot → request body/query/params → every service's input → every response. Response schemas are **whitelists** (`removeAdditional: 'all'`): an unrevealed seed or a password hash cannot leak through a careless object spread, and a response that breaks its contract fails closed. |
| **Tests** | 43 tests: statistical RTP checks over 200k rounds, chain verification, a full Surge round driven by an injected clock, concurrency, validation, authz, cache invalidation. |

## Architecture

```
 Browser (React + canvas)
   │  REST /api/v1            ▲ socket.io (/crash, /user)
   ▼                          │
 api  (Express 5) ──────── Redis adapter ◀── pub/sub ──┐
   │  validate → service → send(whitelist)             │
   │                                                    │
   ├──────── SQL ──────▶ Postgres ◀──────── SQL ─────── worker (BullMQ round engine)
   │                                                    │
   └──────── enqueue/cache ──▶ Redis ◀── jobs/emit ─────┘
```

```
apps/
  api/                 Express API + socket.io server + BullMQ worker (two entry points, one codebase)
    src/config/        Ajv-validated env config (fail fast at boot)
    src/libs/          ajv instances, ServiceBase, unit-of-work transactions, redis, emitter, logger
    src/schemas/       request + response schemas per domain
    src/services/      business logic — one class per file, *.service.js
    src/controllers/   thin: req → Service.run(args, ctx) → send(res, status, data, schema)
    src/engine/        Surge scheduling, job handlers, reconciler
    src/db/            SQL migrations, tiny migration runner, seed
    test/              integration (real Postgres + Redis) and unit tests
  web/                 React 19 + Vite SPA: Surge, Dice, Fairness verifier, Wallet, Admin
packages/
  fairness/            isomorphic game maths shared by server and browser (+ tests)
docs/                  design, execution plan, progress log
```

### The service pattern

```js
export class PlaceDiceBetService extends ServiceBase {
  static schema = { /* Ajv: validated + defaulted before run() */ }
  static transactional = true // opens a transaction, or joins the caller's
  async run () {
    // this.args, this.ctx.db, this.ctx.now(), this.ctx.afterCommit(() => emit(...))
  }
}
```

Side effects that must not happen on rollback (socket events, job scheduling, cache
invalidation) are registered with `ctx.afterCommit()`. `ctx.now()` is injectable, which is how the
tests drive a whole Surge round without sleeping.

## Game maths

**Surge crash point.** `h` = first 52 bits of `HMAC_SHA256(seed, salt)`, `e = 2^52`:

```
crash = max(1.00, floor(100 · (1 − houseEdge) · e / (e − h)) / 100)
```

so `P(crash ≥ x) = (1 − houseEdge) / x` and the return to player is exactly `1 − houseEdge` for
**any** cash-out target. The curve is `multiplier(t) = e^(0.0001 · t_ms)` (2× at ~6.9 s).

**Hash chain.** A random secret `s_N` is hashed repeatedly: `s_{k−1} = sha256(s_k)`. The terminating
hash `s_0` and the salt are published before round one; round *k* plays `s_k`. Once it crashes, anyone
can check the link with standard tools:

```
echo -n <round seed> | sha256sum     # must equal the previous round's seed (or the terminating hash)
```

**Dice.** `roll = floor(10000 · r) / 100` with `r` from `HMAC_SHA256(serverSeed, "clientSeed:nonce")`
— 10,000 equally likely outcomes. Win chances are exact outcome counts; the multiplier is
`(1 − houseEdge) / chance`. The player sees `sha256(serverSeed)` before betting; rotating the seed
reveals it so every past roll can be recomputed in the browser.

## Running

Everything runs in Docker on Node 22 — no local Node needed.

```
docker compose up                       # postgres, redis, deps install, migrate+seed, api, worker, web
docker compose run --rm install npm test   # all tests, with the stack up (isolated fairground_test database)
docker compose down -v                  # stop and wipe data
```

| Service | URL |
|---|---|
| Web | http://localhost:5173 |
| API | http://localhost:4000/api/v1 · health at `/health` |
| Postgres | `localhost:5433` (fairground / fairground) |
| Redis | `localhost:6380` |

## API

See [docs/01-design.md §7–8](docs/01-design.md) for the full REST and socket contract. Every error
has one shape:

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Request validation failed",
             "details": [{ "location": "body", "path": "/amount", "message": "must be integer" }] } }
```

## Not in scope

Real money, KYC, multi-currency, i18n, horizontal scaling and rate limiting beyond the faucet. A
production hash chain would also take its salt from a future public value (for example a block
hash) instead of generating it server-side.
