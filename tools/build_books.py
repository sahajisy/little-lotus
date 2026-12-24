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

    book = {k: BOOK[k] for k in ("title", "by", "source")}
    book["pages"] = len(raw) - (1 if not raw[-1].strip() else 0)
    book["topics"] = [[t, s] for s, t in BOOK["topics"] if t]
    book["contents"] = [list(c) for c in BOOK["contents"]]
    out = {"books": {BOOK["id"]: book}, "topics": topics, "questions": questions}
    (ROOT / "app" / "books.js").write_text("window.SY_BOOKS = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n", encoding="utf-8")
    (ROOT / "app" / "books").mkdir(exist_ok=True)
    (ROOT / "app" / "books" / (BOOK["id"] + ".js")).write_text(
        "SY_BOOK(" + json.dumps(BOOK["id"]) + "," + json.dumps(pages, ensure_ascii=False, separators=(",", ":")) + ");\n", encoding="utf-8")
    print(len(questions), "questions;", dict(by_type))
    for t in topics:
        print(f"  {per_topic[t]:5}  {t}")


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]))
