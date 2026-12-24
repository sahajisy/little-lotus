"""Build quiz questions and a page-by-page reader from a Sahaja Yoga book (PDF).

The questions follow the same rules as the talk questions in build.py, and use
its word lists (chakras, deities, qualities, concepts), read from build.py
itself so the two stay the same. Every question shows one sentence of the book
exactly as printed (lines joined with a space, words split across lines joined
again); the only change is one word hidden behind a blank, or the sentence's
own words shuffled. The answer always shows the sentence unchanged, with its
page.

Usage: python3 -I tools/build_books.py <book.pdf>   (needs pdftotext, from poppler-utils)
Writes: app/books.js           the books, their quiz topics and questions
        app/books/<id>.js      the book's text, page by page, for the reader
"""
import ast
import json
import pathlib
import random
import re
import subprocess
import sys
from collections import Counter

ROOT = pathlib.Path(__file__).resolve().parent.parent

# The word lists and sentence rules, taken from build.py without running it.
_src = (ROOT / "tools" / "build.py").read_text(encoding="utf-8")
_want = {"CHAKRAS", "DEITIES", "QUALITIES", "CONCEPTS", "ASSOC", "LEN_LIMITS", "GOOD_SENTENCE", "ENGLISH",
         "rx_word", "len_tier", "finds", "mostly_english", "CHAKRA_RE", "DEITY_RE", "QUAL_RE", "CONCEPT_RE", "GROUPS"}
_mod = ast.Module(body=[n for n in ast.parse(_src).body
                        if (isinstance(n, ast.FunctionDef) and n.name in _want)
                        or (isinstance(n, ast.Assign) and any(getattr(t, "id", None) in _want for t in n.targets))],
                  type_ignores=[])
_ns = {"re": re}
exec(compile(_mod, "build.py", "exec"), _ns)
GROUPS, ASSOC, CHAKRA_RE = _ns["GROUPS"], _ns["ASSOC"], _ns["CHAKRA_RE"]
GOOD_SENTENCE, len_tier, finds, mostly_english = _ns["GOOD_SENTENCE"], _ns["len_tier"], _ns["finds"], _ns["mostly_english"]

BOOK = {
    "id": "nf",
    "title": "Nirmal Fragrance",
    "by": "Compiled by Rabi Ghosh, with contributions from the Sahaja Yoga collective",
    "source": "https://library.sahajaworld.org/",
    # Quiz topics: (first page, name). None ends a stretch that isn't quizzed (addresses, lists, the map).
    "topics": [(6, "Prayers and poems"), (15, "Shri Yantra, chakras and the subtle system"), (33, "The Science of God"),
               (50, "Swayambhus and the Himalayas"), (69, "Shri Yantra, chakras and the subtle system"),
               (78, "The Revelation"), (96, "The Liver Diet"), (102, "Did we know…?"),
               (142, "Who is Shri Mataji?"), (168, "Roots of Truth: the ancient scriptures"),
               (193, "Talks and interviews"), (256, "Questions She answered"),
               (270, "Sahaja ethics and sweet stories"), (316, "Cleansing and ascent"), (383, "Meditation and Her message"),
               (389, None), (446, "Meditation and Her message"), (450, None)],
    # The book's own contents list (title, first page), as printed on its pages 3 and 4.
    "contents": [
        ("A Humble Prayer at Her Holy Lotus Feet", 6), ("To My Flower Children", 9), ("Mountain", 11), ("Dust Particle", 13),
        ("Explanation of the Shri Yantram", 15), ("Subtle system and position of Chakras within the subtle system", 20),
        ("The Geography of Virata", 30), ("Sacrum Secret (Kundalini)", 31), ("The Science of God", 33),
        ("Geography of a few selected Swayambhus on Earth", 50), ("The Spiritual Significance of the Himalayas", 60),
        ("Position of Chakras and knots (Granthis) in Our Body", 69), ("Position of Chakras in Hands and Feet", 70),
        ("H.H. Shri Mataji's Original Drawings of Chakras on Head and in Hands", 71), ("Sufi and Islamic Names of the Chakras", 72),
        ("Corresponding Raga, and Instruments on the Chakras blessed by H.H. Shri Mataji", 72), ("Unique to Sahaja Yoga", 73),
        ("The Revelation", 78), ("The Liver Diet", 96), ("Did we know…?", 102), ("Who is Shri Mataji?", 142),
        ("This place will be used for our International Seminars (Ganapatipule)", 153), ("World Recognise Mother", 157),
        ("Shri Mataji's International Awards and Recognition", 158), ("Divinity Reveals the Divine Prediction", 162),
        ("Prediction from Nadi Granth", 163), ("Roots of Truth: What the Ancient Scriptures Say (Prophecies Come True)", 168),
        ("Seeking Divine Knowledge: Mother Enlightens", 193), ("Soul and Spirit, Volterra, Italy, 25.07.1986", 194),
        ("H.H. Shri Mataji enlightens seekers with Her advice: Bhartiya Vidya Bhavan, Mumbai, India, 22.03.1977", 200),
        ("Radio Interview: Vienna, Austria, 05.09.1984", 207), ("Interview: Vienna, Austria, 06.09.1984", 213),
        ("Interview, 'Lebensbilder', Austria, 09.07.1985", 225), ("Radio Interview: Hong Kong, 1992", 240),
        ("Frequently asked Questions answered by H.H. Shri Mataji from time to time (Quotes)", 256),
        ("Enlightened narrations on Sahaja Ethics and other sweet stories from our Holy Mother", 270),
        ("Subtle system cleansing, enlightenment and the techniques for ascent", 316), ("Meditation", 383),
        ("Sahaja Yoga Project, Activities and News", 389), ("Nirmal Transformation Pvt. Ltd. (NITL)", 391),
        ("Acquisition of Shri Mataji's house in Chhindwara", 392), ("Vishwa Nirmala Prem Ashram", 394),
        ("International Sahaja Public School, Talnoo, Dharamshala", 399),
        ("International Sahaja Yoga Research & Health Centre, CBD Belapur", 406),
        ("Shri P.K. Salve Kala Pratishthan (Academy), Vaitarna, Maharashtra", 414),
        ("Nargol Project: the historical place where Sahasrara of the Universe was opened, Gujarat, India", 419),
        ("List of a few important Sahaja Yoga establishments and projects, with addresses", 424),
        ("Books Published and Projects related to Sahaja Yoga", 427), ("Vishwa Nirmala Dharma", 435),
        ("Sahaja Yoga Across The Globe (map)", 436), ("Mother's Message to the World", 438), ("Talk After Guru Puja", 446),
        ("Sahasrar Mantra", 449), ("Acknowledgements", 450)],
    "first_page": 5,
}

# Map questions: where each country's pin goes (latitude, longitude), and the names the book uses for them.
COUNTRIES = {
    "India": (21, 78), "Italy": (42.5, 12.5), "United Kingdom": (52.5, -1.5), "USA": (39, -98), "Austria": (47.5, 14.5),
    "France": (46.5, 2.5), "Germany": (51, 10), "Spain": (40, -3.7), "Australia": (-25, 134), "Switzerland": (46.8, 8.2),
    "Turkey": (39, 35), "Nepal": (28.2, 84), "Colombia": (4, -73), "Brazil": (-14, -51), "Romania": (46, 25),
    "Canada": (56, -106), "Russia": (58, 45), "China": (35, 104),
    # Also places of the talks (their titles), for map questions in talk rounds.
    "Greece": (39, 22), "New Zealand": (-41, 174), "Belgium": (50.6, 4.6), "Portugal": (39.5, -8), "Netherlands": (52.2, 5.3),
    "Japan": (36, 138), "Mexico": (23, -102), "Sweden": (62, 15), "Poland": (52, 19), "Ukraine": (49, 32), "Argentina": (-34, -64),
    "Singapore": (1.35, 103.8), "Hong Kong": (22.3, 114.2), "Taiwan": (23.7, 121), "South Africa": (-29, 25), "Ireland": (53.3, -8),
    "Czech Republic": (49.8, 15.5), "Hungary": (47.2, 19.5), "Denmark": (56, 9.5), "Norway": (61, 9), "Finland": (63, 26),
}
ALIAS = {"England": "United Kingdom", "London": "United Kingdom", "UK": "United Kingdom", "Chelsham Road": "United Kingdom",
         "Vienna": "Austria", "Vienna Ashram": "Austria", "New Delhi": "India", "Bombay": "India", "Italia": "Italy",
         "Philadelphia": "USA", "New York": "USA", "American Tour": "USA", "Melbourne": "Australia", "Columbia": "Colombia"}


# Words that would give a map question's answer away.
LEAK = {"India": r"India", "Italy": r"Ital", "United Kingdom": r"Engl|Brit|London|U\.?K\b", "USA": r"Americ|U\.?S\.?A|New York|United States",
        "Austria": r"Austria|Vienn", "France": r"Fran|Paris", "Germany": r"German", "Spain": r"Spain|Spanish", "Australia": r"Australia",
        "Switzerland": r"Swiss|Switz", "Turkey": r"Turk", "Nepal": r"Nepal", "Colombia": r"Colomb|Columb", "Brazil": r"Brazil",
        "Romania": r"Roman", "Canada": r"Canad", "Russia": r"Russia|Moscow|USSR", "China": r"Chin"}


def country_of(place):
    """The country of a place as the book writes it ("Cabella Ligure, Italy"), or None."""
    for part in reversed([x.strip() for x in place.split(",")]):
        name = ALIAS.get(part, part)
        if name in COUNTRIES:
            return name
    return None


# A quote followed by its attribution: "…" H.H. Shri Mataji, Fregene, Italy, 08.05.1988
ATTRIB = re.compile(r"([”\"])\s*(?:H\.\s?H\.\s?)?Shri Mataji\s?,\s*([^\"“”]{3,80}?),\s*\d{1,2}[./]\d{1,2}[./]((?:19|20)\d\d)")
# An entry of the awards list: "Romania 1995: Awarded Honorary Doctorate in Cognitive Science."
AWARD = re.compile(r"^([^:]{3,80}?(?:19|20)\d\d[^:]{0,40}?)\s?:\s(.+)$")
AWARD_PAGES = (158, 159)


def placed_questions(pages, topics, seen):
    """Map and year questions: her quotes that the book dates and places, and the awards list."""
    out, turn = [], 0
    for page, paras in pages.items():
        topic = topic_at(page)
        if not topic:
            continue
        for t in paras:
            items = []
            for m in ATTRIB.finditer(t):
                close = m.start(1)
                opener = "“" if m.group(1) == "”" else '"'
                start = t.rfind(opener, 0, close)
                quote = t[start:close + 1] if start >= 0 else ""
                if start < 0 or len(quote.split()) > 100:
                    # A long quote, or one that began in an earlier paragraph: show its last sentences, as printed.
                    body = t[max(start + 1, 0):close].strip()
                    cuts = [0] + [mm.end() for mm in SPLIT.finditer(body)]
                    keep = len(cuts) - 1
                    while keep > 0 and len(body[cuts[keep - 1]:].split()) <= 50:
                        keep -= 1
                    excerpt = body[cuts[keep]:]
                    if len(excerpt.split()) > 60:
                        continue
                    quote = "…" + excerpt + t[close]
                    start = max(start, 0)
                words = quote.split()
                if len(words) < 6 or not mostly_english(words):
                    continue
                items.append({"q": quote, "s": t[start:m.end()], "where": m.group(2).strip(), "years": [int(m.group(3))], "n": len(words)})
            if page in AWARD_PAGES:
                m = AWARD.match(t)
                if m:
                    prefix, what = m.group(1), m.group(2)
                    ys = [int(y) for y in re.findall(r"(?:19|20)\d\d", prefix)]
                    rng = re.search(r"((?:19|20)\d\d)\s?[-–]\s?((?:19|20)\d\d)", prefix)
                    if rng:
                        ys = list(range(int(rng.group(1)), int(rng.group(2)) + 1))
                    where = re.sub(r"[\s,]*\b(?:19|20)\d\d\b.*$", "", prefix).strip(" ,")
                    items.append({"q": what, "s": t, "where": where, "years": ys, "n": len(what.split()), "award": True})
            for it in items:
                c = country_of(it["where"])
                norm = re.sub(r"\W+", " ", it["s"].lower()).strip()
                if norm in seen:
                    continue
                seen.add(norm)
                base = {"q": it["q"], "s": it["s"], "b": BOOK["id"], "p": page, "x": topics.index(topic), "n": it["n"]}
                if it.get("award"):
                    base["aw"] = 1  # an entry of the awards list, not something she said
                turn += 1
                if c and re.search(LEAK[c], it["q"], re.I):
                    c = None  # the line names its own country: ask for the year instead
                years_leak = any(str(y) in it["q"] for y in it["years"])
                if years_leak and not c:
                    continue
                if c and (turn % 2 or not it["years"] or years_leak):
                    out.append(dict(base, type="map", a=c, hint=str(it["years"][0]) if it["years"] else "", tier=max(1, len_tier(it["n"]))))
                elif it["years"]:
                    ys = it["years"]
                    out.append(dict(base, type="year", a=str(ys[0]) if len(ys) == 1 else f"{ys[0]}–{ys[-1]}" if ys == list(range(ys[0], ys[-1] + 1)) else " and ".join(map(str, ys)),
                                    ys=ys, hint=it["where"], tier=max(2, len_tier(it["n"]))))
    return out


DECOR = re.compile(r"z{6,}|^\s*\d{1,3}\s*$|^\s*Nirmal Fragrance\s*$")
HER_LABEL = re.compile(r"^(?:H\.H\.\s?)?Shri Mataji\s?:\s*")
# Not a plain sentence: brackets, links, another speaker's label, a dated caption or heading, a numbered list item.
BAD = re.compile(r"[\[\]()@]|http|www\.|^(?:Question|Answer|Q|A|Interviewer|Seeker|Sahaja Yogi\s?\d?)\s?[:\-–]|Sahaja Yogi\s?\d?\s?[:\-–]|"
                 r"Shri Mataji\s?:|\d\d\.\d\d\.\d{4}|\b(?:19|20)\d\d\b.*,.*\b(?:India|Italy|Austria|London|USA)\b|\.\s*\d+\.$|^\d+\.")


def balanced(s):
    """Quotation marks open and close within the sentence."""
    return s.count('"') % 2 == 0 and s.count("“") == s.count("”")


SPLIT = re.compile(r"(?<=[.!?])[\"”’']?\s+(?=[\"“‘]?[A-Z])")


def pages_of(pdf):
    raw = subprocess.run(["pdftotext", "-enc", "UTF-8", str(pdf), "-"], capture_output=True, check=True).stdout
    return raw.decode("utf-8").split("\f")


def paragraphs(page_text):
    """The page's paragraphs, lines joined; a word split over two lines ("evolu-" "tion") joined again."""
    out = []
    for block in re.split(r"\n\s*\n", page_text):
        lines = [ln.strip() for ln in block.splitlines() if ln.strip() and not DECOR.search(ln)]
        if not lines:
            continue
        text = lines[0]
        for ln in lines[1:]:
            if re.search(r"[a-z]-$", text) and re.match(r"[a-z]", ln):
                text = text[:-1] + ln
            else:
                text += " " + ln
        text = re.sub(r"\s+", " ", text).strip()
        if text:
            out.append(text)
    return out


def topic_at(page):
    name = None
    for start, t in BOOK["topics"]:
        if page >= start:
            name = t
    return name


def main(pdf):
    random.seed(108)
    raw = pages_of(pdf)
    pages = {}
    for i, t in enumerate(raw, start=1):
        if i >= BOOK["first_page"]:
            ps = paragraphs(t)
            if ps:
                pages[i] = ps
    topics = list(dict.fromkeys(t for _, t in BOOK["topics"] if t))
    questions, seen, by_type, per_topic = [], set(), Counter(), Counter()

    for page, paras in pages.items():
        topic = topic_at(page)
        if not topic:
            continue
        per_page = Counter()
        x = topics.index(topic)
        prev = pages.get(page - 1)
        # A page that starts in the middle of a sentence (the last page ended without a full stop): skip that piece.
        carried = bool(prev) and not re.search(r"[.!?][\"”’']?$", prev[-1])
        for pi, para in enumerate(paras):
            for si, s in enumerate(SPLIT.split(para)):
                if carried and pi == 0 and si == 0:
                    continue
                # "Shri Mataji: …" marks her answer in an interview; the label isn't part of the sentence.
                s = HER_LABEL.sub("", s.strip())
                if not GOOD_SENTENCE.match(s) or BAD.search(s) or not balanced(s):
                    continue
                words = s.split()
                n = len(words)
                if n < 5 or n > 60 or not mostly_english(words):
                    continue
                norm = re.sub(r"\W+", " ", s.lower()).strip()
                if norm in seen:
                    continue
                hits = {g: finds(s, rx) for g, rx in GROUPS.items()}
                ch_hits = hits["chakra"]
                base = {"s": s, "b": BOOK["id"], "p": page, "x": x, "n": n, "c": next(iter(ch_hits), None)}
                made = None
                # 1. A chakra named with its own deity or quality: hide the chakra.
                others = set(hits["deity"]) | set(hits["quality"]) | set(hits["concept"])
                if len(ch_hits) == 1 and n >= 7:
                    (ch, found), = ch_hits.items()
                    if len(found) == 1 and ASSOC[ch] & others:
                        made = {"type": "blank", "g": "chakra", "k": ch, "a": found[0], "rx": CHAKRA_RE[ch],
                                "c": ch, "tier": len_tier(n), "link": 1}
                # 2. One key word of a group, no other word of that group in the sentence.
                if not made and per_page["word"] < 3 and n >= 8:
                    for g in ("deity", "chakra", "concept", "quality"):
                        if len(hits[g]) != 1:
                            continue
                        (term, found), = hits[g].items()
                        if len(found) != 1:
                            continue
                        floor = {"deity": 0, "chakra": 0, "concept": 2, "quality": 2}[g]
                        made = {"type": "blank", "g": g, "k": term, "a": found[0], "rx": GROUPS[g][term],
                                "tier": max(floor, len_tier(n)), "link": 0}
                        per_page["word"] += 1
                        break
                if made:
                    if per_page[made["k"]] >= 2:
                        continue
                    per_page[made["k"]] += 1
                    rx = made.pop("rx")
                    q = dict(base, **made)
                    q["q"] = rx.sub("_____", s, count=1)
                    if q["c"] is None:
                        del q["c"]
                # 3. Put the words in order: short sentences with a key word.
                elif 5 <= n <= 9 and per_page["order"] < 1 and (hits["deity"] or hits["chakra"] or hits["concept"]):
                    per_page["order"] += 1
                    q = dict(base, type="order", tier=1)
                # 4. Which part of the book is this from? Sentences with a key word, ages 14 and up.
                elif 10 <= n <= 35 and per_page["chapter"] < 1 and any(hits.values()):
                    per_page["chapter"] += 1
                    q = dict(base, type="chapter", a=topic, tier=max(2, len_tier(n)))
                else:
                    continue
                if q.get("c") is None:
                    q.pop("c", None)
                seen.add(norm)
                questions.append(q)
                by_type[q["type"] + (":" + q["g"] if "g" in q else "")] += 1
                per_topic[topic] += 1

    for q in placed_questions(pages, topics, seen):
        questions.append(q)
        by_type[q["type"]] += 1
        per_topic[topics[q["x"]]] += 1

    book = {k: BOOK[k] for k in ("title", "by", "source")}
    book["pages"] = len(raw) - (1 if not raw[-1].strip() else 0)
    book["topics"] = [[t, s] for s, t in BOOK["topics"] if t]
    book["contents"] = [list(c) for c in BOOK["contents"]]
    out = {"books": {BOOK["id"]: book}, "topics": topics, "places": COUNTRIES, "questions": questions}
    (ROOT / "app" / "books.js").write_text("window.SY_BOOKS = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    (ROOT / "app" / "books").mkdir(exist_ok=True)
    (ROOT / "app" / "books" / (BOOK["id"] + ".js")).write_text(
        "SY_BOOK(" + json.dumps(BOOK["id"]) + "," + json.dumps(pages, ensure_ascii=False, separators=(",", ":")) + ");\n", encoding="utf-8")
    print(len(questions), "questions;", dict(by_type))
    for t in topics:
        print(f"  {per_topic[t]:5}  {t}")


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]))
