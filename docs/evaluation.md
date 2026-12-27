# Does it help? 2,000 random walks in Jongno

Run on 2026-12-27 with `node scripts/evaluate.ts`. The numbers below come from `docs/evaluation.json`.

- Start and end: random points of the Jongno walking network, 0.8 to 2 km apart in a straight line, fixed random seed
- Walking speed 0.7 m/s, 5 minutes in every shelter, routes at most 30% longer than the shortest walk
- Dates: Tue 2027-01-05, Sat 2027-01-09, Sun 2027-01-10. None is a public holiday

## Walks whose longest stretch outside stays within a limit

Each cell reads: shortest walk → warm route.

| Departure | Cold-wave advisory | 400 m | 600 m | 800 m |
|---|---|---|---|---|
| Tue 10:00 | no | 0.2% → 7.1% | 1.6% → 34.5% | 8.6% → 59.7% |
| Tue 10:00 | yes | 0.2% → 7.1% | 1.6% → 34.5% | 8.6% → 59.7% |
| Tue 15:40 | no | 0% → 0.3% | 0.8% → 6.3% | 3% → 22.1% |
| Tue 15:40 | yes | 0% → 0.3% | 0.8% → 6.3% | 3% → 22.1% |
| Tue 19:00 | no | 0% → 0% | 0% → 0.1% | 0.1% → 1.3% |
| Tue 19:00 | yes | 0% → 0% | 0% → 0.7% | 1.1% → 8.9% |
| Sat 10:00 | no | 0% → 0% | 0.1% → 0.2% | 0.5% → 4.3% |
| Sat 10:00 | yes | 0% → 0.2% | 0.1% → 1.1% | 1.1% → 10.3% |
| Sun 14:00 | no | 0% → 0% | 0% → 0.1% | 0.1% → 1.9% |
| Sun 14:00 | yes | 0% → 0% | 0% → 0.8% | 1.1% → 9.2% |

## How much shorter the longest stretch gets

The medians cover only the walks where a warm route exists.

| Departure | Advisory | Any improvement | Cut by a third or more | Median longest stretch | Median extra walk | No improvement |
|---|---|---|---|---|---|---|
| Tue 10:00 | no | 96.1% | 73.3% | 1,571 m → 699 m | 341 m | 3.9% |
| Tue 10:00 | yes | 96.1% | 73.3% | 1,571 m → 699 m | 341 m | 3.9% |
| Tue 15:40 | no | 94.6% | 59% | 1,783 m → 1,031 m | 271 m | 5.4% |
| Tue 15:40 | yes | 94.6% | 59% | 1,783 m → 1,031 m | 271 m | 5.4% |
| Tue 19:00 | no | 62.8% | 7.5% | 1,957 m → 1,685 m | 84 m | 37.2% |
| Tue 19:00 | yes | 90.6% | 45.2% | 1,850 m → 1,198 m | 255 m | 9.4% |
| Sat 10:00 | no | 85.9% | 34.7% | 1,914 m → 1,340 m | 258 m | 14.1% |
| Sat 10:00 | yes | 92.3% | 47.6% | 1,838 m → 1,179 m | 266 m | 7.7% |
| Sun 14:00 | no | 74% | 18.6% | 1,941 m → 1,456 m | 230 m | 26% |
| Sun 14:00 | yes | 92% | 46.6% | 1,841 m → 1,179 m | 265 m | 8% |

## Limits of this test

- Points are spread evenly over the network, not where older adults actually walk.
- A shelter counts as reached at the nearest network point within 80 m, not at its door.
- Opening hours are the published ones. Nobody visited the shelters.
- "Any improvement" includes small ones, so read it together with the next column.
