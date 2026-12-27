"""Download the two Seoul open-data files this app is built from.

Both are served without login and with no usage restriction:
  OA-21066  cold-wave shelters      https://data.seoul.go.kr/dataList/OA-21066/S/1/datasetView.do
  OA-21208  walking network         https://data.seoul.go.kr/dataList/OA-21208/S/1/datasetView.do
Files stay exactly as received (EUC-KR). data/raw/received.json records when.
"""
import datetime, hashlib, json, pathlib, sys, urllib.parse, urllib.request

URL = "https://datafile.seoul.go.kr/bigfile/iot/sheet/csv/download.do"
RAW = pathlib.Path(__file__).resolve().parent.parent / "data" / "raw"
KST = datetime.timezone(datetime.timedelta(hours=9))


def form(inf_id, total, order, col, txt):
    return {"srvType": "S", "infId": inf_id, "serviceKind": "1", "pageNo": "1",
            "gridTotalCnt": str(total), "ssUserId": "SAMPLE_VIEW", "strWhere": "",
            "strOrderby": order, "filterCol": col, "txtFilter": txt}


SOURCES = {
    "shelters": ("shelters_OA-21066.csv", form("OA-21066", 2531, "SNO ASC", "필터선택", ""), 300_000),
    "walk": ("walk_jongno_OA-21208.csv", form("OA-21208", 491082, "SGG_CD ASC", "SGG_NM", "종로구"), 3_000_000),
}


def main():
    RAW.mkdir(parents=True, exist_ok=True)
    log_path = RAW / "received.json"
    log = json.loads(log_path.read_text("utf-8")) if log_path.exists() else {}
    for key in sys.argv[1:] or SOURCES:
        name, fields, minimum = SOURCES[key]
        req = urllib.request.Request(URL, urllib.parse.urlencode(fields).encode("utf-8"))
        with urllib.request.urlopen(req, timeout=100) as res:
            body = res.read()
        if len(body) < minimum:
            sys.exit(f"{name}: only {len(body)} bytes: {body[:300].decode('cp949', 'replace')}")
        (RAW / name).write_bytes(body)
        log[key] = {"file": name, "received": datetime.datetime.now(KST).isoformat(timespec="seconds"),
                    "bytes": len(body), "rows": body.count(b"\n"), "sha256": hashlib.sha256(body).hexdigest()}
        print(name, log[key]["bytes"], "bytes", log[key]["rows"], "lines")
    log_path.write_text(json.dumps(log, ensure_ascii=False, indent=2) + "\n", "utf-8")


if __name__ == "__main__":
    main()
