"""Turn the raw Seoul files into the static files the browser loads.

  data/raw/shelters_OA-21066.csv    -> public/data/shelters.json
  data/raw/walk_jongno_OA-21208.csv -> public/data/walk-jongno.json
"""
import collections, csv, json, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "data"
DAY = {d: i for i, d in enumerate("월화수목금토일", 1)}
KIND = {"금융기관": "bank", "우체국": "post", "공공청사": "office", "복지?문화?체육시설": "culture",
        "종교시설": "religious", "유통?판매?서비스시설": "store", "철도?역사": "station",
        "의료시설": "medical", "회원이용시설": "members", "특수근로자 쉼터": "workers", "기타": "other"}


def load(name):
    return json.loads((ROOT / "data" / name).read_text("utf-8"))


def rows(name):
    with open(ROOT / "data" / "raw" / name, encoding="cp949", newline="") as f:
        return list(csv.DictReader(f))


def minutes(text):
    h, m = text.split(":")
    return int(h) * 60 + int(m)


def squash(text):
    return re.sub(r"\s+", " ", text.strip())


def span(days, start, end, advisory=False, holiday=False):
    """One opening period. end < start means it runs past midnight."""
    o, c = minutes(start), minutes(end)
    return {"d": [] if holiday else days, "o": o, "c": c if c > o else c + 1440,
            **({"a": 1} if advisory else {}), **({"h": 1} if holiday else {})}


def written(periods):
    """Periods as people write them in data/*.json."""
    return [span(p.get("days", []), p["open"], p["close"], p.get("advisory", False), p.get("holiday", False))
            for p in periods]


def without(hours, start, end):
    """Cuts a daily break out of every period."""
    a, b = minutes(start), minutes(end)
    parts = [{**p, "o": o, "c": c} for p in hours for o, c in ((p["o"], min(p["c"], a)), (max(p["o"], b), p["c"]))]
    return [p for p in parts if p["o"] < p["c"]]


def build_shelters():
    received = load("raw/received.json")["shelters"]["received"]
    overrides = load("overrides.json")["shelters"]
    rules = {r["remark"]: r for r in load("remark_rules.json")["rules"]}
    out, unread = [], collections.Counter()
    for r in rows("shelters_OA-21066.csv"):
        remark = squash(r["비고"])
        # Public offices: wherever a remark explains the evening and weekend hours of an
        # ordinary office, they are for advisories. An office that says nothing is read the same way.
        advisory = bool(re.search("특보|경보", remark)) or KIND[r["시설구분2"]] == "office"
        rule = rules.get(remark)
        hours = []
        for col, conditional in (("기본운영", False), ("연장운영", advisory), ("추가운영", advisory)):
            if col != "기본운영" and r[f"{col}_운영여부"] != "Y":
                continue
            days = [DAY[d] for d in r[f"{col}_요일"].split(",") if d]
            start, end = r[f"{col}_시작시간"], r[f"{col}_종료시간"]
            if days and start and end and start != end:  # 22:00 to 22:00 means no extension
                hours.append(span(days, start, end, conditional))
        if rule:
            hours = written(rule["hours"]) if "hours" in rule else hours + written(rule.get("add", []))
            if "without" in rule:
                hours = without(hours, *rule["without"])
        fixed = overrides.get(r["순번"])
        if fixed:
            assert fixed["name"] == r["쉼터명칭"], (fixed["name"], r["쉼터명칭"])
            hours = written(fixed["hours"])
        restricted = r["시설구분1"] == "특정계층이용시설"
        if not rule and not restricted:
            unread[remark] += 1
        out.append({
            "id": int(r["순번"]), "name": r["쉼터명칭"], "kind": KIND[r["시설구분2"]],
            "gu": r["도로명주소"].split()[1], "addr": r["도로명주소"].replace("서울특별시 ", ""),
            "lat": float(r["위도"]), "lon": float(r["경도"]), "hours": hours,
            # ok: usable. check: the remark is unread, or was read and settles nothing. restricted: members only.
            "use": "restricted" if restricted else rule.get("use", "ok") if rule else "ok" if fixed else "check",
            **({"nth": rule["closedNth"]} if rule and "closedNth" in rule else {}),
            **({"remark": remark.replace("?", "·")} if remark else {}),
            **({"fix": fixed["source"]} if fixed else {}),
        })
    write("shelters.json", {"received": received, "source": "https://data.seoul.go.kr/dataList/OA-21066/S/1/datasetView.do",
                            "holidays": sorted(load("holidays.json")), "shelters": out})
    print("shelters", len(out), collections.Counter(s["use"] for s in out),
          "| Jongno", collections.Counter(s["use"] for s in out if s["gu"] == "종로구"),
          "| remarks still unread", len(unread), "covering", sum(unread.values()))


def build_walk():
    received = load("raw/received.json")["walk"]["received"]
    num = lambda s: int(s.replace(",", ""))
    data = rows("walk_jongno_OA-21208.csv")
    pos, links, skipped = {}, [], 0
    for r in data:
        if r["노드링크 유형"] == "NODE":
            pos[num(r["노드 ID"])] = tuple(map(float, r["노드 WKT"][6:-1].split()))
    for r in data:
        if r["노드링크 유형"] != "LINK":
            continue
        # The first digit of the type code is walking. Eight links have 0 there.
        if r["링크 유형 코드"][0] != "1":
            skipped += 1
            continue
        a, b = num(r["시작노드 ID"]), num(r["종료노드 ID"])
        line = [tuple(map(float, p.split())) for p in r["링크 WKT"][11:-1].split(",")]
        pos.setdefault(a, line[0])  # nodes just over the district border have no row of their own
        pos.setdefault(b, line[-1])
        indoor = r["지하철네트워크"] == "1" or r["건물내"] == "1"
        links.append((a, b, float(r["링크 길이"].replace(",", "")), indoor, line))
    parent = {n: n for n in pos}

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for a, b, *_ in links:
        parent[find(a)] = find(b)
    main, size = collections.Counter(find(n) for n in pos).most_common(1)[0]
    keep = sorted(n for n in pos if find(n) == main)
    index = {n: i for i, n in enumerate(keep)}
    micro = lambda p: (round(p[0] * 1e6), round(p[1] * 1e6))
    nodes, last = [], (0, 0)
    for n in keep:
        p = micro(pos[n])
        nodes += [p[0] - last[0], p[1] - last[1]]
        last = p
    packed = []
    for a, b, length, indoor, line in links:
        if a not in index or b not in index:
            continue
        near = lambda p, q: abs(p[0] - q[0]) + abs(p[1] - q[1])
        if near(line[0], pos[a]) > near(line[-1], pos[a]):
            line = line[::-1]
        shape, prev = [], micro(pos[a])
        for p in line[1:-1]:
            q = micro(p)
            shape += [q[0] - prev[0], q[1] - prev[1]]
            prev = q
        packed.append([index[a], index[b], round(length * 10), int(indoor), *shape])
    write("walk-jongno.json", {"received": received, "surveyed": 2020, "gu": "종로구", "nodes": nodes, "links": packed})
    print("walk: nodes", len(keep), "of", len(pos), "| links", len(packed), "| non-walking links skipped", skipped,
          "| indoor", sum(p[3] for p in packed))


def write(name, data):
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(name, (OUT / name).stat().st_size, "bytes")


if __name__ == "__main__":
    build_shelters()
    build_walk()
