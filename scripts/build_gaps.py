"""Builds public/data/gaps.json: for every 100 m square of Seoul that has a street,
which shelters can be reached on foot within 400 m of it.

Run after build_data.py. Needs data/raw/walk/*.csv (scripts/fetch_walk_all.py).

A square stands for the outdoor street metres in it. Its distance is measured along the walking
network from one point: the piece of street nearest the middle of those metres. `--check`
compares that shortcut with the exact answer for every metre of street.
"""
import collections, heapq, math, sys

from build_data import ROOT, load, rows, write
from romanize import place

METRES = 400        # the walk
REACH = 80          # a shelter counts as reached at the nearest street within this distance, as in planner.ts
CELL = 100 / math.cos(math.radians(37.55))  # 100 m on the ground, in Web Mercator metres
PIECE = 20
R = 6378137.0
KX = math.cos(math.radians(37.55)) * math.pi / 180 * 6371008.8
KY = math.pi / 180 * 6371008.8

mercator = lambda lon, lat: (R * math.radians(lon), R * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)))


def read_links():
    """Every walking link of the city: a, b, metres, indoor, line, (gu, dong)."""
    links = []
    for path in sorted((ROOT / "data" / "raw" / "walk").glob("*.csv")):
        for r in rows(f"walk/{path.name}"):
            if r["노드링크 유형"] != "LINK" or r["링크 유형 코드"][0] != "1":
                continue
            line = [tuple(map(float, p.split())) for p in r["링크 WKT"][11:-1].split(",")]
            links.append((r["시작노드 ID"], r["종료노드 ID"], float(r["링크 길이"].replace(",", "")),
                          r["지하철네트워크"] == "1" or r["건물내"] == "1", line, (r["시군구명"], r["읍면동명"])))
    return links


def pieces(line, metres):
    """Cuts a link into pieces of at most PIECE metres: (lon, lat, metres from its start, metres)."""
    drawn = [math.hypot((q[0] - p[0]) * KX, (q[1] - p[1]) * KY) for p, q in zip(line, line[1:])]
    total = sum(drawn)
    if not total:
        return
    n = max(1, math.ceil(metres / PIECE))
    i, before = 0, 0.0
    for k in range(n):
        at = (k + 0.5) / n * total
        while i < len(drawn) - 1 and before + drawn[i] < at:
            before += drawn[i]
            i += 1
        f = (at - before) / drawn[i] if drawn[i] else 0
        p, q = line[i], line[i + 1]
        yield p[0] + f * (q[0] - p[0]), p[1] + f * (q[1] - p[1]), (k + 0.5) / n * metres, metres / n


def snap(shelters, links):
    """The nearest point of the network for each shelter: (link, metres from its start, metres away)."""
    size = REACH * 1.5
    grid = collections.defaultdict(list)
    box = lambda lon, lat: (int(lon * KX // size), int(lat * KY // size))
    for l, (_, _, metres, _, line, _) in enumerate(links):
        for lon, lat, at, _ in pieces(line, metres):
            grid[box(lon, lat)].append((lon, lat, l, at))
    out = {}
    for s in shelters:
        x, y = box(s["lon"], s["lat"])
        best = min(((math.hypot((lon - s["lon"]) * KX, (lat - s["lat"]) * KY), l, at)
                    for i in (x - 1, x, x + 1) for j in (y - 1, y, y + 1) for lon, lat, l, at in grid[i, j]), default=None)
        if best and best[0] <= REACH:
            out[s["id"]] = (best[1], best[2], best[0])
    return out


def flood(starts, graph, limit):
    """Shortest walks from the starts to every node within the limit."""
    done, queue = {}, [(d, n) for n, d in starts if d <= limit]
    heapq.heapify(queue)
    while queue:
        d, n = heapq.heappop(queue)
        if n in done:
            continue
        done[n] = d
        for m, w in graph[n]:
            if m not in done and d + w <= limit:
                heapq.heappush(queue, (d + w, m))
    return done


def main():
    data = load("../public/data/shelters.json")
    shelters = [s for s in data["shelters"] if s["use"] != "restricted"]
    links = read_links()
    graph = collections.defaultdict(list)
    for a, b, metres, *_ in links:
        graph[a].append((b, metres))
        graph[b].append((a, metres))

    # squares
    cells = {}
    for l, (_, _, metres, indoor, line, dong) in enumerate(links):
        if indoor:
            continue
        for lon, lat, at, m in pieces(line, metres):
            x, y = mercator(lon, lat)
            c = cells.setdefault((int(y // CELL), int(x // CELL)), {"m": 0.0, "x": 0.0, "y": 0.0, "p": [], "d": collections.Counter()})
            c["m"] += m
            c["x"] += x * m
            c["y"] += y * m
            c["p"].append((x, y, l, at))
            c["d"][dong] += m
    probes = collections.defaultdict(list)
    for key, c in cells.items():
        cx, cy = c["x"] / c["m"], c["y"] / c["m"]
        _, _, l, at = min(c["p"], key=lambda p: math.hypot(p[0] - cx, p[1] - cy))
        probes[l].append((key, at))
        c["near"] = []

    # walks from every shelter
    at_node = collections.defaultdict(list)
    for l in probes:
        at_node[links[l][0]].append(l)
        at_node[links[l][1]].append(l)
    spots = snap(shelters, links)
    order = [s for s in shelters if s["id"] in spots]
    for i, s in enumerate(order):
        l, at, away = spots[s["id"]]
        a, b, metres = links[l][:3]
        done = flood([(a, away + at), (b, away + metres - at)], graph, METRES)
        for k in {l, *(k for n in done for k in at_node[n])}:
            ka, kb, km = links[k][:3]
            for key, p in probes.get(k, ()):
                walk = min(done.get(ka, 1e9) + p, done.get(kb, 1e9) + km - p, away + abs(p - at) if k == l else 1e9)
                if walk <= METRES:
                    cells[key]["near"].append(i)

    keys = sorted(cells, reverse=True)
    top, left = max(k[0] for k in keys), min(k[1] for k in keys)
    height, width = top - min(k[0] for k in keys) + 1, max(k[1] for k in keys) - left + 1
    keys.sort(key=lambda k: (-k[0], k[1]))  # row by row from the north-west
    gus = sorted({d[0] for k in keys for d in cells[k]["d"]})
    dongs = sorted({cells[k]["d"].most_common(1)[0][0] for k in keys})
    dongs = sorted({*dongs, *(links[spots[s["id"]][0]][5] for s in order)})
    number = {d: i for i, d in enumerate(dongs)}
    flat, last = [], 0
    for k in keys:
        n = (top - k[0]) * width + k[1] - left
        flat.append(n - last)
        last = n
    received = load("raw/received.json")["shelters"]["received"]
    write("gaps.json", {
        "received": received, "surveyed": 2020, "metres": METRES,
        "grid": {"left": left * CELL, "top": (top + 1) * CELL, "size": CELL, "width": width, "height": height},
        "gus": [[g, place(g)] for g in gus],
        "dongs": [[gus.index(g), d, place(d)] for g, d in dongs],
        "shelters": [s["id"] for s in order], "home": [number[links[spots[s["id"]][0]][5]] for s in order],
        "cells": flat, "street": [round(cells[k]["m"]) for k in keys],
        "dong": [number[cells[k]["d"].most_common(1)[0][0]] for k in keys],
        "count": [len(cells[k]["near"]) for k in keys], "near": [i for k in keys for i in cells[k]["near"]],
    })
    print("squares", len(keys), "| street km", round(sum(c["m"] for c in cells.values()) / 1000), "| grid", width, "x", height,
          "| shelters", len(order), "of", len(shelters), "| pairs", sum(len(c["near"]) for c in cells.values()),
          "| never reached", round(100 * sum(c["m"] for c in cells.values() if not c["near"]) / sum(c["m"] for c in cells.values()), 1), "%")
    print("too far from any street:", [f"{s['gu']} {s['name']}" for s in shelters if s["id"] not in spots])

    if "--check" in sys.argv:
        for name, open_now in (("banks and offices", lambda s: s["use"] == "ok"),
                               ("without banks", lambda s: s["use"] == "ok" and s["kind"] != "bank"),
                               ("libraries and the like", lambda s: s["use"] == "ok" and s["kind"] == "culture")):
            ids = {i for i, s in enumerate(order) if open_now(s)}
            total = sum(c["m"] for c in cells.values())
            short = 1 - sum(c["m"] for c in cells.values() if ids.intersection(c["near"])) / total
            # exact: every link is covered from its ends, and from any shelter standing on it
            inside, starts = collections.defaultdict(list), []
            for i in ids:
                l, at, away = spots[order[i]["id"]]
                a, b, metres = links[l][:3]
                starts += [(a, away + at), (b, away + metres - at)]
                inside[l].append((at, away))
            done = flood(starts, graph, METRES)
            covered = 0.0
            for l, (a, b, metres, indoor, line, _) in enumerate(links):
                if indoor or len(set(line)) < 2:
                    continue
                da, db = done.get(a, 1e9), done.get(b, 1e9)
                spans = [(0, METRES - da), (metres - (METRES - db), metres)] + [(at - METRES + away, at + METRES - away) for at, away in inside.get(l, ())]
                end = 0.0
                for x, y in sorted((max(0, x), min(metres, y)) for x, y in spans if y > x):
                    if y > end:
                        covered += y - max(x, end)
                        end = y
            print(f"check {name}: no shelter within {METRES} m for {short:.1%} by squares, {1 - covered / total:.1%} exactly")


main()
