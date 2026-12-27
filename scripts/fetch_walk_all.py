"""Download the walking network (OA-21208) for every district of Seoul, one file each.

Only the citywide gap map needs these; routes use the Jongno file from fetch_data.py.
Files already on disk are kept, so a broken run can simply be started again.
"""
import concurrent.futures, pathlib, sys, urllib.parse, urllib.request

from fetch_data import RAW, URL, form

GU = ("종로구 중구 용산구 성동구 광진구 동대문구 중랑구 성북구 강북구 도봉구 노원구 은평구 서대문구 마포구 양천구 "
      "강서구 구로구 금천구 영등포구 동작구 관악구 서초구 강남구 송파구 강동구").split()


def get(gu):
    path = RAW / "walk" / f"{gu}.csv"
    if path.exists():
        return f"{gu} kept"
    fields = form("OA-21208", 491082, "SGG_CD ASC", "SGG_NM", gu)
    req = urllib.request.Request(URL, urllib.parse.urlencode(fields).encode("utf-8"))
    with urllib.request.urlopen(req, timeout=300) as res:
        body = res.read()
    # A cut file would end inside a row: every row has as many quotes as the header.
    lines = body.rstrip(b"\r\n").split(b"\n")
    if len(lines) < 5000 or lines[-1].count(b'"') != lines[1].count(b'"'):
        return f"{gu} FAILED: {len(body)} bytes, last row {lines[-1][:80]!r}"
    path.write_bytes(body)
    return f"{gu} {len(body)} bytes {len(lines) - 1} rows"


if __name__ == "__main__":
    (RAW / "walk").mkdir(parents=True, exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        for line in pool.map(get, sys.argv[1:] or GU):
            print(line, flush=True)
