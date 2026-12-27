# Where and when does Seoul have no open shelter?

Run on 2026-12-27 with `node scripts/gap_report.ts`. The numbers come from `docs/gaps.json`.

| Time | Cold-wave advisory | Open shelters | Streets with none within a 400 m walk |
|---|---|---|---|
| Tue 12-29 10:00 | no | 1,728 | 48.4% |
| Tue 12-29 15:50 | no | 1,728 | 48.4% |
| Tue 12-29 16:10 | no | 804 | 64.7% |
| Tue 12-29 18:10 | no | 152 | 92.8% |
| Tue 12-29 18:10 | yes | 399 | 80.5% |
| Tue 12-29 22:00 | yes | 46 | 98.3% |
| Tue 12-29 03:00 | no | 1 | 99.9% |
| Tue 12-29 03:00 | yes | 25 | 99.1% |
| Sat 01-02 14:00 | no | 210 | 90.2% |
| Sat 01-02 14:00 | yes | 326 | 85.5% |
| Sun 01-03 14:00 | no | 164 | 92.3% |
| Sun 01-03 14:00 | yes | 282 | 87.2% |
| Seollal, Sun 02-07 14:00 | no | 10 | 99.5% |
| Seollal, Sun 02-07 14:00 | yes | 61 | 97% |

On an ordinary weekday the lights go on at 09:00 (51% of the streets), drop at 16:00 when the banks close (35%), and nearly all go out at 18:00 (7%).

## How it was measured

- All 25 districts of the city's walking network (OA-21208, surveyed in 2020), 12,510 km of outdoor street. Both sides of a road count, and so do paths in parks and on hillsides.
- The streets are cut into 44,124 squares of 100 m. Each square is measured from one point, along the network, not in a straight line. Compared with the exact answer for every metre of street, the shortcut was off by 0.2 points or less in three trials (`python scripts/build_gaps.py --check`).
- A shelter joins the network at the nearest street within 80 m. Seven are farther away and are not counted.
- 765 members-only places and 4 unclear ones are not counted.

## How the opening hours were read

The city file holds a timetable and a free-text remark. All 184 different remarks were read one by one by Claude Code and written down as rules in `data/remark_rules.json`. 22 of them carry a note on a judgement call. The main ones:

- A public holiday counts as closed unless the remark says the place opens.
- Where the timetable and the remark disagree, the shorter hours win.
- Of the 240 public offices with evening or weekend hours, 193 say those are for advisories. The other 47, mostly in Gangnam-gu and Gangseo-gu, do not say. Unless their remark gives everyday hours, they are read the same way.
- An extension that starts and ends at the same minute is no extension.

Nobody phoned or visited the shelters. The map shows published hours, not what someone found at the door.
