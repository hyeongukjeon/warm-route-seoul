"""Revised Romanization of Seoul place names, with the sound changes that road signs follow.

신림동 -> Sillim-dong, 을지로1가 -> Euljiro 1-ga
"""
import re

LEAD = "g kk n d tt r m b pp s ss _ j jj ch k t p h".split()
VOWEL = "a ae ya yae eo e yeo ye o wa wae oe yo u wo we wi yu eu ui i".split()
# The sound a final consonant has: before a consonant or at the end, and carried over to a vowel.
TAIL = ["", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "l", "l", "l", "p", "l", "m", "p", "p", "t", "t", "ng", "t",
        "t", "k", "t", "p", "t"]
CARRY = ["", "g", "kk", "ks", "n", "nj", "n", "d", "r", "lg", "lm", "lb", "ls", "lt", "lp", "r", "m", "b", "ps", "s", "ss",
         "ng", "j", "ch", "k", "t", "p", ""]
NASAL = {"k": "ng", "t": "n", "p": "m"}


def word(text):
    out, tail = "", 0
    for ch in text:
        code = ord(ch) - 0xAC00
        lead, vowel, final = LEAD[code // 588], VOWEL[code % 588 // 28], code % 28
        end = TAIL[tail]
        if lead == "_":
            end, lead = CARRY[tail], ""
        elif lead in "nm" and end in NASAL:
            end = NASAL[end]
        elif lead == "r":
            if end in ("n", "l"):
                end, lead = "l", "l"
            elif end:
                end, lead = NASAL.get(end, end), "n"
        elif lead == "n" and end == "l":
            lead = "l"
        out += end + lead + vowel
        tail = final
    return (out + TAIL[tail]).capitalize()


def place(name):
    m = re.fullmatch(r"([가-힣]+?)(\d*)(동|가|구|로)", name)
    if not m:
        return word(name)
    stem, number, unit = m.groups()
    unit = {"동": "dong", "가": "ga", "구": "gu", "로": "ro"}[unit]
    if unit == "ro":
        return word(name)
    return f"{word(stem)} {number}-{unit}" if number else f"{word(stem)}-{unit}"


if __name__ == "__main__":
    known = """신림동 Sillim-dong|압구정동 Apgujeong-dong|청량리동 Cheongnyangni-dong|하왕십리동 Hawangsimni-dong|역삼동 Yeoksam-dong
목동 Mok-dong|상일동 Sangil-dong|답십리동 Dapsimni-dong|신길동 Singil-dong|천호동 Cheonho-dong|북아현동 Bugahyeon-dong|합정동 Hapjeong-dong
낙원동 Nagwon-dong|옥인동 Ogin-dong|석관동 Seokgwan-dong|을지로1가 Euljiro 1-ga|종로3가 Jongno 3-ga|종로구 Jongno-gu|강남구 Gangnam-gu
관악구 Gwanak-gu|영등포구 Yeongdeungpo-gu|중랑구 Jungnang-gu|성북구 Seongbuk-gu|구로구 Guro-gu|서대문구 Seodaemun-gu|은평구 Eunpyeong-gu
대림동 Daerim-dong|독산동 Doksan-dong|응암동 Eungam-dong|불광동 Bulgwang-dong|창신동 Changsin-dong|망우동 Mangu-dong|월계동 Wolgye-dong"""
    for pair in re.split(r"[|\n]", known):
        ko, en = pair.split(" ", 1)
        assert place(ko) == en, (ko, place(ko), en)
    print("ok")
