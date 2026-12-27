# Warm Route Seoul

A winter walk across Seoul, past shelters whose doors will still be open when you get there.

**Open the app:** https://warm-route-seoul.amplify.app (no sign-in, Korean and English)

![The planner: two ways to walk from Bokjeong Senior Center to Tapgol Park, and the departure times below](docs/images/planner.jpg)

Seoul publishes a list of 2,531 cold-wave shelters: community centers, bank branches, libraries. On a Tuesday at 10:00,
1,728 of the ones anyone may enter are open. At 18:10 it is 152. A map of places does not tell you which door will be
open when you reach it.

Warm Route Seoul checks each door at the minute you would arrive. It is made for someone whose parent is in their 70s and
still walks alone.

## What it does

- **Two ways to walk.** You give a start, a destination, a departure time and the longest stretch outside you accept. The
  app shows the shortest walk next to the warm route, and compares their longest unbroken stretch outside.
- **When to leave.** One bar for every ten minutes of the day. If nothing helps at your time, the app says so and offers a
  time that works.
- **Send to my parent.** A link that opens as large, plain steps: when to leave, which door to enter, when to set off
  again. It also prints on one page. The start and the destination travel only in the part of the link after `#`, which
  browsers do not send to the server.
- **Gap map.** For district staff: which streets of Seoul have no open shelter within a 400 m walk, hour by hour, and
  which closed doors would help most if they opened. Open it at [`#gaps`](https://warm-route-seoul.amplify.app/#gaps).

The example in the picture, on Tuesday 29 December 2026 at 0.7 m/s with 5 minutes in each shelter:

| Walk | Longest stretch outside | Whole walk | Shelters |
|---|---|---|---|
| Shortest, leaving at 15:00 | 1,226 m | 1,560 m | 1 |
| Warm route, leaving at 15:00 | 599 m | 1,853 m | 3 |
| Warm route, leaving at 15:40 | 1,067 m | 1,603 m | 1 |

Forty minutes make the difference, because the banks close at 16:00.

| What a parent receives | The gap map, Saturday 14:00 |
|---|---|
| <img src="docs/images/letter.jpg" alt="Large steps: leave at 3:00 PM, walk 12 minutes, go in and rest 5 minutes" width="260"> | <img src="docs/images/gap-map.jpg" alt="Seoul at 14:00 on a Saturday: 90% of the streets have no open shelter within 400 m" width="520"> |

## Does it help?

2,000 random walks in Jongno, the old center of the city. The table shows how many keep the longest stretch outside
within 800 m.

| Departure | Shortest walk | Warm route |
|---|---|---|
| Tue 10:00 | 8.6% | 59.7% |
| Tue 15:40 | 3% | 22.1% |
| Tue 19:00, no advisory | 0.1% | 1.3% |
| Tue 19:00, cold-wave advisory | 1.1% | 8.9% |
| Sun 14:00, no advisory | 0.1% | 1.9% |

In the evening and on weekends there is little a route can do, because the doors are shut. All results, with the walks
that did not improve, are in [docs/evaluation.md](docs/evaluation.md). The citywide numbers are in [docs/gaps.md](docs/gaps.md).

## How it works

```mermaid
flowchart LR
  city["Seoul Open Data<br>shelters and walking network"] --> scripts["scripts/*.py"]
  scripts --> files["Static files"]
  scripts --> db[("Postgres on Amplify")]
  files --> worker["Route search<br>in a Web Worker"]
  worker --> page["The page"]
  db -- "which shelters are open<br>at this minute?" --> page
```

- **Opening hours.** The city file has a timetable and a free-text remark, which may say that the evening hours need a
  cold-wave advisory, or that the place is closed on some Mondays. All 184 different remarks were read and written down as rules in
  [data/remark_rules.json](data/remark_rules.json). Four shelters stayed unclear and are never used.
- **Route search.** It runs in the browser ([src/core/planner.ts](src/core/planner.ts)). It remembers how far you have
  walked outside since the last open shelter, drops any route over your limit, and allows at most 30% more than the
  shortest walk. It never sends you on a detour to wait for a door to open; it suggests leaving later instead.
- **One rule, two copies.** The database function `open_shelters` and the browser code in
  [src/core/hours.ts](src/core/hours.ts) answer the same question. `scripts/check_db_parity.ts` compared 404,960 answers
  and found no difference. While you use the app, it asks the database about each shelter on the route again.
- **What the server learns.** It gets a time and whether an advisory is in force. It never gets a start or a destination.
- **When the backend is away,** routes and maps still work from the static files, and the page says that it could not check.

## Run it

You need Node.js 24 or later. No AWS account is needed.

```bash
npm ci
npm run dev
```

Everything works except the check against the database. The tests need no network either:

```bash
npm test
npm run lint
npm run build
```

### With your own Amplify backend

You need the AWS CLI (built with 2.44.8) and `aws login`. This creates an app called `warm-route-seoul` in your account.

1. Build and deploy once. This makes the `preview` environment and its database, and applies `migrations/`.

   ```bash
   npm run build
   aws amplifygen3 deploy --prebuilt
   ```

2. Put the two values of your new backend into `.env.local`. Both may be public: the key only reaches what row level
   security allows, which here is reading.

   ```bash
   aws amplifygen3 backend info --app warm-route-seoul --env preview --query BackendUrl --output text
   aws amplifygen3 backend info --app warm-route-seoul --env preview --query PublishableKey --output text
   ```

   ```ini
   AMPLIFY_BACKEND_URL=https://...
   AMPLIFY_BACKEND_PUBLISHABLE_KEY=...
   ```

3. Load the shelters, compare the database with the browser code, then build and deploy again so the page knows its backend.

   ```bash
   node --env-file=.env.local scripts/load_db.ts
   node --env-file=.env.local scripts/check_db_parity.ts
   npm run build
   aws amplifygen3 deploy --prebuilt
   ```

`production` has a database of its own that starts empty, so it needs its own load and its own build. Deploy once with
`-e production`, save its two values in `.env.live` together with `AWS_REGION=<your region>` (production's address does not
name one), then:

```bash
node --env-file=.env.live scripts/load_db.ts
node --env-file=.env.live scripts/check_db_parity.ts
node --env-file=.env.live node_modules/vite/bin/vite.js build
aws amplifygen3 deploy --prebuilt -e production
```

On the free plan the backend pauses after 7 days without use, and visitors cannot wake it. A paused one comes back with:

```bash
aws amplifygen3 backend resume --app warm-route-seoul
```

[A GitHub workflow](.github/workflows/keep-awake.yml) asks the backend one question a day so that this does not happen. In a
fork, set the repository variables `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` first.

### Newer city data

You need Python 3 (used with 3.13), no packages. The second pair is only for the gap map and downloads about 110 MB.

```bash
python scripts/fetch_data.py
python scripts/build_data.py

python scripts/fetch_walk_all.py
python scripts/build_gaps.py
```

`build_data.py` prints how many remarks it has not seen before. Shelters with such a remark are left out until someone
reads it and adds a rule. Run `npm test` and `scripts/load_db.ts` afterwards.

## Limits

- These are published hours. Nobody visited or phoned the shelters, so call ahead.
- No older adult has tested the app yet.
- A shelter counts as reached at the nearest point of the walking network within 80 m, not at its entrance.
- The walking network was surveyed in 2020. Slopes, stairs and ice are not taken into account.
- Routes work in Jongno-gu only. The gap map covers all 25 districts.
- You switch the cold-wave advisory on yourself; the app does not read it from the weather service.
- The app does not say how long anyone can stay out in the cold. On the coldest days, staying in comes first.

## Where things are

| Folder | What is in it |
|---|---|
| `src/core` | Opening hours, walking network, route search, gap map. No screen code |
| `src` | The pages, in Korean and English |
| `migrations` | Tables, read-only access rules and the `open_shelters` function |
| `scripts` | Download, build, load, compare, evaluate |
| `data` | The city files as received, the rules made from the remarks, one correction with its source |
| `tests` | 70 tests, run with Node's own test runner |
| `docs` | Results and the record of how the Amplify skill was used |
| `film` | The code that made the demo video |

## How it was built

Built with Claude Code and the `aws-amplify` skill from the AWS Agent Toolkit, for the AWS Amplify your Ideas Competition.
The skill's installation and every use of it are recorded in [docs/agent-toolkit](docs/agent-toolkit/README.md). A person
chose the problem, who it is for and what to build next. Claude Code wrote the code and read the remarks.

## Data and licenses

The code is under the [MIT License](LICENSE). The data keeps its own terms:

- Shelters: Seoul Open Data Plaza, [OA-21066](https://data.seoul.go.kr/dataList/OA-21066/S/1/datasetView.do), received 27 December 2026
- Walking network: Seoul Open Data Plaza, [OA-21208](https://data.seoul.go.kr/dataList/OA-21208/S/1/datasetView.do), received 27 December 2026
- Subway stations: © OpenStreetMap contributors, ODbL
- Map: OpenFreeMap © OpenMapTiles, data from OpenStreetMap
- Weather: Open-Meteo, with the Korea Meteorological Administration's wind chill formula
- Type: Do Hyeon and IBM Plex Sans KR, SIL Open Font License
