/* Little Lotus: quizzes and talks built only from Shri Mataji's caption files.
   Her sentences are always shown exactly as captioned. A question may hide one
   word behind a blank or shuffle the sentence's own words; every answer then
   reveals the sentence unchanged, with the talk, date and moment it comes from. */
(function () {
  "use strict";

  const D = window.SY_DATA;
  const AGES = D.ages; // ["1-6", "7-13", "14-18", "19-25", "26+"]
  const AGE_NAMES = ["Little ones", "Children", "Teens", "Young adults", "Adults"];
  const OPTION_COUNT = [2, 3, 4, 4, 4];
  const ROUND_SIZE = [6, 10, 10, 12, 12];
  const CHAKRA_COLOR = {
    Mooladhara: "var(--c-mooladhara)", Swadishthan: "var(--c-swadishthan)", Nabhi: "var(--c-nabhi)",
    Void: "var(--c-void)", Heart: "var(--c-heart)", Vishuddhi: "var(--c-vishuddhi)",
    Agnya: "var(--c-agnya)", Sahasrara: "var(--c-sahasrara)"
  };
  const LANGS = [["en", "English", "English"], ["hi", "हिंदी", "Hindi"], ["mr", "मराठी", "Marathi"]];
  const LANG_LABEL = { en: "English", hi: "हिंदी", mr: "मराठी" };
  const SPEECH_LANG = { en: "en-IN", hi: "hi-IN", mr: "mr-IN" };
  const TILE_COLORS = ["var(--c-mooladhara)", "var(--c-swadishthan)", "var(--c-nabhi)", "var(--c-vishuddhi)"];
  const TYPE_PROMPT = {
    blank: "Which word did Shri Mataji say?",
    order: "Put her words back in order",
    puja: "At which puja did Shri Mataji say this?",
    decade: "In which decade did Shri Mataji say this?",
    chapter: "Which part of the book is this from?",
    letters: "Build the missing word",
    spot: "One word has been changed. Tap it.",
    match: "Match each line with its missing word",
    map: "Where did Shri Mataji say this?",
    year: "In which year did Shri Mataji say this?"
  };
  const promptFor = q => q.aw && q.type === "map" ? "Where did this happen?" : q.aw && q.type === "year" ? "In which year did this happen?" : q.b && q.type === "blank" ? "Which word completes this line from the book?" : q.b && q.type === "order" ? "Put the words back in order" : TYPE_PROMPT[q.type];

  /* ---------------------------------------------------------------- utils */
  const APP_VERSION = "1.3";
  const $ = (sel, root = document) => root.querySelector(sel);
  // WebVTT character references (e.g. &nbsp;) are shown as the characters they stand for.
  const VTT_REFS = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&nbsp;": "\u00a0", "&lrm;": "\u200e", "&rlm;": "\u200f" };
  const vtt = s => String(s).replace(/&(?:amp|lt|gt|nbsp|lrm|rlm);/g, r => VTT_REFS[r]);
  const main = $("#main");
  // Fill the page, skipping empty slots (an optional section that isn't there) instead of printing "null".
  const setMain = (...kids) => main.replaceChildren(...kids.flat().filter(k => k != null && k !== false));
  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k === "style") n.style.cssText = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else if (k === "html") n.innerHTML = v;
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) n.append(kid.nodeType ? kid : vtt(kid));
    return n;
  }
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const sample = (a, n) => shuffle(a).slice(0, n);
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem("cq:" + k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("cq:" + k, JSON.stringify(v)); } catch (e) { /* storage unavailable */ } }
  };
  const fmtTime = s => { s = Math.max(0, s | 0); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };
  const talk = id => { const t = D.talks[id]; return { id, title: t[0], date: t[1], pujas: t[2], events: t[3], chakras: t[4], langs: t[5] || ["en"] }; };
  // Link to a talk in the reader, in the language of the sentence, at its moment.
  const talkHref = (id, lang, at) => `#/talk/${id}${lang && lang !== "en" ? "~" + lang : ""}${at != null ? "@" + at : ""}`;
  const ytLink = (id, at) => "https://www.youtube.com/watch?v=" + id + (at ? "&t=" + Math.max(0, at | 0) + "s" : "");
  const ytShort = (id, at) => "https://youtu.be/" + id + (at ? "?t=" + Math.max(0, at | 0) : "");
  const niceDate = d => {
    if (!d) return "";
    const [y, m, dd] = d.split("-").map(Number);
    if (!m || m > 12) return String(y);
    return new Date(Date.UTC(y, m - 1, dd || 1)).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
  };

  // Open outside links in the system browser / YouTube app when running inside the Android app.
  function openExternal(url) {
    if (window.Android && window.Android.openUrl) window.Android.openUrl(url);
    else window.open(url, "_blank", "noopener");
  }
  document.addEventListener("click", e => {
    const a = e.target.closest("a[data-ext]");
    if (!a) return;
    e.preventDefault();
    openExternal(a.href);
  });

  function speak(text, lang) {
    lang = lang || "en";
    const clean = vtt(text).replace(/_{3,}/g, lang === "en" ? " blank " : " … ");
    if (window.Android && window.Android.speakLang) { window.Android.speakLang(clean, SPEECH_LANG[lang]); return; }
    if (window.Android && window.Android.speak) { window.Android.speak(clean); return; }
    if (!("speechSynthesis" in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = SPEECH_LANG[lang]; u.rate = 0.92;
    speechSynthesis.speak(u);
  }
  const canSpeak = () => !!(window.Android && window.Android.speak) || "speechSynthesis" in window;

  /* ---------------------------------------------------------------- lotus */
  // The lotus opens with age: a three-petal bud for the little ones, nine open petals for adults.
  const LOTUS_STAGES = [
    { petals: 3, spread: 16, len: 0.82, width: 0.30 },
    { petals: 5, spread: 19, len: 0.86, width: 0.30 },
    { petals: 7, spread: 21, len: 0.90, width: 0.31 },
    { petals: 7, spread: 25, len: 0.92, width: 0.30 },
    { petals: 9, spread: 21, len: 0.95, width: 0.28 }
  ];
  const PETAL_COLORS = ["#E5484D", "#FF8A3D", "#FFC93C", "#3FBF7F", "#4DA3FF", "#7B6CF6", "#C77DFF"];
  function lotusSVG(stage, cls, animate) {
    const st = LOTUS_STAGES[stage] || LOTUS_STAGES[2];
    const mid = (st.petals - 1) / 2, L = 62, ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 120 92"); svg.setAttribute("class", cls); svg.setAttribute("aria-hidden", "true");
    const order = [...Array(st.petals).keys()].sort((a, b) => Math.abs(b - mid) - Math.abs(a - mid));
    order.forEach((i, n) => {
      const k = i - mid, len = L * st.len * (1 - 0.07 * Math.abs(k)), w = len * st.width;
      const color = PETAL_COLORS[Math.round((i / Math.max(1, st.petals - 1)) * (PETAL_COLORS.length - 1))];
      const g = document.createElementNS(ns, "g");
      g.setAttribute("transform", `translate(60 78) rotate(${k * st.spread})`);
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", `M0 0C${-w} ${-len * .4} ${-w * .55} ${-len * .85} 0 ${-len}C${w * .55} ${-len * .85} ${w} ${-len * .4} 0 0Z`);
      path.setAttribute("fill", color); path.setAttribute("stroke", "#fff"); path.setAttribute("stroke-width", "1.6");
      if (animate) { path.setAttribute("class", "petal"); path.style.animationDelay = (n * 0.06) + "s"; }
      g.append(path); svg.append(g);
    });
    const seed = document.createElementNS(ns, "circle");
    seed.setAttribute("cx", "60"); seed.setAttribute("cy", "77"); seed.setAttribute("r", "4.2"); seed.setAttribute("fill", "#FFE08A");
    const water = document.createElementNS(ns, "path");
    water.setAttribute("d", "M22 86h76"); water.setAttribute("stroke", "currentColor"); water.setAttribute("stroke-width", "3"); water.setAttribute("stroke-linecap", "round"); water.setAttribute("opacity", ".35");
    svg.append(seed, water);
    return svg;
  }
  // The whole look (palette, shapes, type) follows the age group.
  function applyAge() {
    document.documentElement.setAttribute("data-age", String(state.tier));
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue("--paper").trim() || "#1D2047";
  }

  /* -------------------------------------------------------------- indexes */
  // Books (books.js): their questions join the bank, numbered after the talk questions.
  const BK = window.SY_BOOKS || { books: {}, topics: [], questions: [] };
  BK.questions.forEach((q, i) => { q.id = D.questions.length + i; });
  const Q = D.questions.concat(BK.questions);
  const bookHref = (b, page, qid) => `#/book/${b}/${page}${qid != null ? "@" + qid : ""}`;
  // A short line naming where a question comes from.
  // What a question shows before it is answered (map and year questions: the line, with its year or place as a clue).
  const shownText = q => { if (q.type === "blank") return q.q; if (q.type !== "map" && q.type !== "year") return q.s; const clue = q.hintText || q.hint; return q.q + (clue ? ` (${clue})` : ""); };
  // Map questions: the answer and other countries, with pins far enough apart to tell apart on a world map.
  function mapChoices(q, n) {
    const P = BK.places, at = c => P[c], far = (a, b) => Math.hypot(at(a)[0] - at(b)[0], at(a)[1] - at(b)[1]) >= 18;
    const out = [q.a];
    for (const c of shuffle(Object.keys(P))) { if (out.length >= n) break; if (out.every(o => far(o, c))) out.push(c); }
    return shuffle(out);
  }
  const YEAR_MIN = 1970, YEAR_MAX = 2011;
  /* A world map zoomed to the given countries, with a labelled pin for each (1, 2, 3… or A, B, C…). */
  function mapSVG(countries, label = k => k + 1) {
    const W = window.SY_WORLD, svgNS = "http://www.w3.org/2000/svg";
    const mk = (tag, attrs) => { const n = document.createElementNS(svgNS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
    // Zoom to the pins: their box with a margin, at least twice as wide as tall, inside the world.
    const xy = countries.map(c => [BK.places[c][1] + 180, 84 - BK.places[c][0]]);
    let x0 = Math.min(...xy.map(p => p[0])) - 22, x1 = Math.max(...xy.map(p => p[0])) + 22;
    let y0 = Math.min(...xy.map(p => p[1])) - 16, y1 = Math.max(...xy.map(p => p[1])) + 16;
    const grow = (a, b, need) => { const extra = Math.max(0, need - (b - a)) / 2; return [a - extra, b + extra]; };
    [y0, y1] = grow(y0, y1, (x1 - x0) / 2.4); [x0, x1] = grow(x0, x1, (y1 - y0) * 1.6);
    const fit = (a, b, max) => { const w = Math.min(b - a, max); a = Math.max(0, Math.min(a, max - w)); return [a, a + w]; };
    [x0, x1] = fit(x0, x1, W.w); [y0, y1] = fit(y0, y1, W.h);
    const pr = (x1 - x0) / 34; // pin size follows the zoom
    const svg = mk("svg", { viewBox: `${x0.toFixed(1)} ${y0.toFixed(1)} ${(x1 - x0).toFixed(1)} ${(y1 - y0).toFixed(1)}`, class: "worldmap", role: "img", "aria-label": "World map with " + countries.length + " labelled places" });
    svg.append(mk("path", { d: W.d, class: "land" }));
    const pins = xy.map(([x, y], k) => {
      const g = mk("g", { class: "pin", "aria-label": `${label(k)}: ${countries[k]}` });
      g.append(mk("circle", { cx: x, cy: y, r: pr.toFixed(2), "stroke-width": (pr / 5).toFixed(2) }));
      const t = mk("text", { x, y: (y + pr * 0.38).toFixed(2), "text-anchor": "middle", "font-size": (pr * 1.1).toFixed(2) }); t.textContent = label(k); g.append(t);
      svg.append(g); return g;
    });
    return { svg, pins };
  }
  const srcText = q => q.b ? `${BK.books[q.b].title}, page ${q.p}` : talk(q.t).title + " · " + fmtTime(q.at);
  const PLACES_TOPIC = "Places and years"; // the book's map and year questions together
  function topicMatches(q, topic) {
    if (topic && topic.kind === "books") return !!q.b && (topic.name === BK.books[q.b].title || BK.topics[q.x] === topic.name || (topic.name === PLACES_TOPIC && (q.type === "map" || q.type === "year")));
    if (q.b) return false; // "Everything" and the talk topics are the talks
    if (!topic || topic.kind === "all") return true;
    const t = D.talks[q.t];
    if (topic.kind === "pujas") return t[2].includes(topic.name);
    if (topic.kind === "events") return t[3].includes(topic.name);
    if (topic.kind === "chakras") return q.c === topic.name;
    return true;
  }
  function suitable(q, tier) {
    if (q.tier > tier) return false;
    if (tier === 0) return q.type === "blank" && (q.g === "chakra" || q.g === "deity");
    return true;
  }
  function poolFor(topic, tier, lang) {
    lang = lang || state.lang;
    return Q.filter(q => (q.l || "en") === lang && suitable(q, tier) && topicMatches(q, topic));
  }
  const countCache = {};
  function countFor(topic, tier, lang) {
    lang = lang || state.lang;
    const k = lang + "|" + topic.kind + "|" + topic.name + "|" + tier;
    if (!(k in countCache)) countCache[k] = poolFor(topic, tier, lang).length;
    return countCache[k];
  }

  /* ---------------------------------------------------------------- state */
  const state = {
    tier: store.get("tier", 1),
    topic: store.get("topic", { kind: "all", name: "Everything" }),
    topicKind: store.get("topicKind", "pujas"),
    lang: store.get("lang", "en")
  };
  if (!LANG_LABEL[state.lang]) state.lang = "en";
  const saveState = () => { store.set("tier", state.tier); store.set("topic", state.topic); store.set("topicKind", state.topicKind); store.set("lang", state.lang); };

  /* ------------------------------------------------------ shared pickers */
  function agePicker(onChange) {
    const wrap = el("div", { class: "ages", role: "group", "aria-label": "Age group" });
    AGES.forEach((a, i) => wrap.append(el("button", {
      class: "age", "aria-pressed": String(i === state.tier),
      onclick: () => { state.tier = i; saveState(); applyAge(); onChange(); }
    }, lotusSVG(i, "bloom"), el("b", {}, a), el("span", {}, AGE_NAMES[i]))));
    return wrap;
  }

  function langPicker(onChange) {
    const seg = el("div", { class: "seg langs", role: "group", "aria-label": "Language of her words" });
    LANGS.forEach(([k, label, en]) => seg.append(el("button", {
      lang: k, "aria-pressed": String(state.lang === k), title: en,
      onclick: () => {
        state.lang = k;
        if (countFor(state.topic, state.tier) < 4) state.topic = { kind: "all", name: "Everything" };
        saveState(); onChange();
      }
    }, label)));
    return el("section", { class: "card" },
      el("div", { class: "spread" }, el("h2", {}, "Language"), seg),
      el("p", { class: "muted" }, {
        en: "Talks Shri Mataji gave in English.",
        hi: "Talks Shri Mataji gave in Hindi, from the Hindi captions exactly as written.",
        mr: "Talks Shri Mataji gave in Marathi, from the Marathi captions exactly as written."
      }[state.lang]));
  }

  function topicPicker(onChange) {
    const box = el("div", { class: "card" });
    const kinds = [["pujas", "Pujas"], ["events", "Events"], ["chakras", "Chakras"], ...(BK.topics.length ? [["books", "Books"]] : [])];
    const seg = el("div", { class: "seg", role: "group", "aria-label": "Topic type" });
    kinds.forEach(([k, label]) => seg.append(el("button", {
      "aria-pressed": String(state.topicKind === k),
      onclick: () => { state.topicKind = k; saveState(); onChange(); }
    }, label)));
    const chips = el("div", { class: "chips", role: "group", "aria-label": "Topic" });
    const all = { kind: "all", name: "Everything" };
    const mk = topic => {
      const n = countFor(topic, state.tier);
      const on = state.topic.kind === topic.kind && state.topic.name === topic.name;
      return el("button", {
        class: "chip", "aria-pressed": String(on), disabled: n < 4 || null,
        onclick: () => { state.topic = topic; saveState(); onChange(); }
      }, topic.kind === "chakras" ? el("span", { class: "dot", style: "--dot:" + CHAKRA_COLOR[topic.name] }) : null,
        topic.name, el("small", {}, n.toLocaleString()));
    };
    if (state.topicKind === "books") Object.values(BK.books).forEach(b => chips.append(mk({ kind: "books", name: b.title })));
    else chips.append(mk(all));
    (state.topicKind === "books" ? [PLACES_TOPIC, ...BK.topics] : D.categories[state.topicKind] || []).forEach(name => {
      const topic = { kind: state.topicKind, name };
      if (state.lang === "en" || countFor(topic, state.tier) > 0) chips.append(mk(topic));
    });
    box.append(el("div", { class: "spread" }, el("h2", {}, "Choose a topic"), seg), chips);
    return box;
  }

  /* ----------------------------------------------------------- play page */
  const HERO = [
    ["Hello, little lotus!", "Listen to a sentence, pick the missing word, and hear Shri Mataji say it."],
    ["Learn from Shri Mataji's own words", "Every question is one of her sentences. Answer it, then watch the moment she said it."],
    ["Learn from Shri Mataji's own words", "Every question is a sentence from one of Shri Mataji's talks, exactly as captioned. Answer, then see where and when she said it, and listen to that moment."],
    ["Shri Mataji's words, exactly as captioned", "Each question is one of her sentences from a captioned talk. Answer, then read where and when she said it, and listen to that moment."],
    ["Shri Mataji's words, exactly as captioned", "Each question is one of her sentences from a captioned talk, unchanged. After each answer you can read the whole passage, see the date and place, and listen to her."]
  ];
  function renderPlay() {
    const best = store.get("best", {});
    const key = state.topic.kind + "|" + state.topic.name + "|" + state.tier;
    const n = countFor(state.topic, state.tier);
    setMain(
      el("section", { class: "intro hero" },
        el("div", { class: "intro" },
          el("p", { class: "label" }, HERO[state.tier][0]),
          el("h1", {}, "Little Lotus"),
          el("p", {}, HERO[state.tier][1])),
        lotusSVG(state.tier, "hero-lotus", true)),
      todayCard(),
      langPicker(renderPlay),
      el("section", { class: "card" },
        el("div", { class: "spread" }, el("h2", {}, "Who is playing?"), el("span", { class: "muted" }, "Age group")),
        agePicker(renderPlay)),
      topicPicker(renderPlay),
      el("section", { class: "card" },
        el("div", { class: "spread" },
          el("div", {},
            el("h3", {}, state.topic.name),
            el("p", { class: "muted nums" }, `${n.toLocaleString()} questions for ages ${AGES[state.tier]}` + (best[key] ? ` · Best: ${best[key]} stars` : ""))),
          el("div", { class: "row" },
            el("a", { class: "btn ghost", href: "#/print" }, "Print worksheets"),
            el("button", { class: "btn accent", disabled: n < 4 || null, onclick: startQuiz }, "Start quiz")))),
      el("section", { class: "card" },
        el("div", { class: "spread" },
          el("div", {},
            el("h3", {}, "Play together"),
            el("p", { class: "muted" }, "A quiz for a class or a group in one room, on one big screen. Players answer on their phones, in teams with cards, or both.")),
          el("a", { class: "btn ghost", href: "#/group" }, "Play together"))),
      el("p", { class: "feedback-line muted" }, "Enjoying Little Lotus? ", el("a", { href: "#/feedback" }, "Give feedback"))
    );
  }

  // One sentence a day, the same for everyone on that date.
  function todayCard() {
    const fit = q => !q.b && q.n >= 8 && q.n <= 30 && (q.type === "blank" || q.type === "order");
    let pool = Q.filter(q => fit(q) && (q.l || "en") === state.lang);
    if (!pool.length) pool = Q.filter(q => fit(q) && !q.l);
    if (!pool.length) return null;
    const d = new Date(), day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
    const q = pool[(day * 2654435761 >>> 0) % pool.length];
    const t = talk(q.t);
    return el("section", { class: "card today" },
      el("p", { class: "label" }, "Her words for today"),
      el("blockquote", { class: "saying", lang: q.l || "en" }, q.s),
      el("div", { class: "spread" },
        el("span", { class: "muted" }, t.title + " · " + fmtTime(q.at)),
        el("div", { class: "row" },
          el("a", { class: "btn small", href: ytLink(q.t, q.at), "data-ext": "" }, "▶ Listen"),
          canSpeak() ? el("button", { class: "btn ghost small", onclick: () => speak(q.s, q.l) }, "🔊 Read aloud") : null)));
  }

  /* --------------------------------------------------------------- quiz */
  let quiz = null;

  // keep: optional filter on questions; size: optional round length.
  function pickRound(topic, tier, keep, size) {
    const pool = keep ? poolFor(topic, tier).filter(keep) : poolFor(topic, tier);
    size = Math.min(size || ROUND_SIZE[tier], pool.length);
    // Prefer questions made for this age, then the age below, then the rest.
    const weight = q => q.tier === tier ? 4 : q.tier === tier - 1 ? 2 : 1;
    const picked = [], used = new Set(), talksUsed = {};
    const order = pool.map(q => [q, Math.random() ** (1 / weight(q))]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    for (const q of order) {
      if (picked.length >= size) break;
      const from = q.t || q.b + q.p;
      if ((talksUsed[from] || 0) >= 2) continue; // spread questions over many talks or pages
      picked.push(q); used.add(q.id); talksUsed[from] = (talksUsed[from] || 0) + 1;
    }
    for (const q of order) { if (picked.length >= size) break; if (!used.has(q.id)) picked.push(q); }
    return shuffle(picked);
  }

  function matchCase(word, like) {
    if (like === like.toUpperCase() && like.length > 1) return word.toUpperCase();
    if (like[0] === like[0].toUpperCase()) return word[0].toUpperCase() + word.slice(1);
    return word[0].toLowerCase() + word.slice(1);
  }

  function optionsFor(q, tier) {
    const n = OPTION_COUNT[tier];
    if (q.type === "blank" && q.l) {
      const pool = D.options.dev[q.g].filter(o => o !== q.k && o !== q.a && !q.s.includes(o));
      return shuffle([q.a, ...sample(pool, n - 1)]);
    }
    if (q.type === "blank") {
      const pool = D.options[q.g].filter(o => o.toLowerCase() !== q.k.toLowerCase() && !new RegExp("\\b" + o + "\\b", "i").test(q.s));
      const caseless = q.g === "quality" || q.g === "concept";
      const distract = sample(pool, n - 1).map(o => caseless ? matchCase(o, q.a) : o);
      return shuffle([q.a, ...distract]);
    }
    if (q.type === "puja") {
      const own = D.talks[q.t][2];
      return shuffle([q.a, ...sample(D.options.puja.filter(p => !own.includes(p)), n - 1)]);
    }
    if (q.type === "map") return mapChoices(q, n);
    if (q.type === "year") {
      // Other years: the answer moved by a few years, written the same way ("1993", or "1989–1994").
      const shifts = shuffle([-9, -7, -5, -4, -3, 3, 4, 5, 7, 9]).filter(d => q.ys.every(y => y + d >= YEAR_MIN && y + d <= YEAR_MAX)).slice(0, n - 1);
      return shuffle([q.a, ...shifts.map(d => q.a.replace(/(19|20)\d\d/g, y => String(+y + d)))]);
    }
    if (q.type === "chapter") return shuffle([q.a, ...sample(BK.topics.filter(t => t !== q.a), n - 1)]);
    if (q.type === "decade") {
      const all = D.options.decade.includes(q.a) ? D.options.decade : D.options.decade.concat(q.a);
      return shuffle([q.a, ...sample(all.filter(d => d !== q.a), n - 1)]);
    }
    return [];
  }

  /* Book rounds mix in hands-on questions, made from "pick the word" questions as the round is drawn:
     build the word from its letters, spot the one changed word, and match three lines with their words.
     The answer always shows the book's sentence unchanged. */
  function swapWord(q) {
    if (q.l || !D.options[q.g]) return null;
    const pool = D.options[q.g].filter(o => o.toLowerCase() !== q.k.toLowerCase() && o.toLowerCase() !== q.a.toLowerCase() && !new RegExp("\\b" + o + "\\b", "i").test(q.s));
    if (!pool.length) return null;
    const w = sample(pool, 1)[0];
    return q.g === "quality" || q.g === "concept" ? matchCase(w, q.a) : w;
  }
  function mixTypes(qs, tier) {
    if (tier === 0) return qs;
    const trio = [];
    for (const q of qs) if (q.type === "blank" && q.n <= 28 && trio.length < 3 && !trio.some(t => t.a.toLowerCase() === q.a.toLowerCase())) trio.push(q);
    const match = trio.length === 3 && qs.length >= 8 ? { type: "match", items: trio, tier, id: "m" + trio.map(q => q.id).join("-") } : null;
    const out = [];
    let k = 0;
    for (const q of qs) {
      if (match && match.items.includes(q)) { if (q === match.items[0]) out.push(match); continue; }
      if (q.type === "blank") {
        const turn = k++ % 4;
        if (turn === 1 && /^[A-Za-z]{3,10}$/.test(q.a)) { out.push(Object.assign({}, q, { type: "letters" })); continue; }
        const swap = turn === 2 && tier >= 2 ? swapWord(q) : null;
        if (swap) { out.push(Object.assign({}, q, { type: "spot", swap })); continue; }
      }
      out.push(q);
    }
    return out;
  }
  /* Talk rounds (ages 14 and up): one or two of her sentences become "slide to the year", from the talk's date.
     "Which decade" questions go first, then "which puja", then the others. */
  const talkYear = id => { const y = parseInt((D.talks[id][1] || "").slice(0, 4), 10); return y >= YEAR_MIN && y <= YEAR_MAX ? y : null; };
  // The country of a talk, from the places its title names (cities included), when it names exactly one.
  const TALK_PLACES = [
    ["United Kingdom", "UK|U\\.K\\.|England|Britain|London|Brighton|Hampstead|Shudy Camps|Ipswich|Chelsham Road|Dollis Hill|Birmingham|Derby|Hounslow|Margate|Lodge Hill|Wimbledon|Manchester|Scotland|Wales"],
    ["India", "India|Delhi|Pune|Poona|Bombay|Mumbai|Ganapatipule|Rahuri|Kalwe|Kalwa|Bordi|Noida|Nashik|Nasik|Kolhapur|Lonavala|Calcutta|Kolkata|Madras|Chennai|Hyderabad|Nagpur|Sangli|Alibag|Brahmapuri|Vaitarna|Vaitharna|Dhulia|Jaipur|Bangalore|Chhindwara|Shrirampur|Aurangabad"],
    ["Italy", "Italy|Italia|Cabella|Rome|Roma|Lecco|Lago di Braies|Milan|Fregene|Volterra|Magallano|Genova|Genoa"],
    ["Australia", "Australia|Sydney|Melbourne|Perth|Canberra|Adelaide|Brisbane|Burwood"],
    ["USA", "USA|U\\.S\\.A|New York|Los Angeles|San Diego|New Jersey|California|Canajoharie|Houston|Boston|Washington|Philadelphia|Chicago|Seattle|Dallas|Atlanta|Miami"],
    ["France", "France|Paris|Avignon"], ["Austria", "Austria|Vienna|Wien|Mödling"], ["Turkey", "Turkey|Istanbul|Antalya"],
    ["Switzerland", "Switzerland|Friburg|Fribourg|Geneva|Zurich|Zürich"], ["Germany", "Germany|Frankfurt|Grafenaschau|Munich|Berlin|Cologne|Köln"],
    ["Greece", "Greece|Athens"], ["New Zealand", "New Zealand|Auckland|Wellington"], ["Canada", "Canada|Vancouver|Toronto|Montreal"],
    ["Portugal", "Portugal|Lisbon"], ["Netherlands", "Netherlands|Holland|Den Haag|Amsterdam|The Hague"], ["Spain", "Spain|Madrid|Barcelona"],
    ["Belgium", "Belgium|Brussels"], ["Brazil", "Brazil|Brasil"], ["Russia", "Russia|Moscow|St\\.? Petersburg|Togliatti"], ["Colombia", "Colombia|Bogota"],
    ["Hong Kong", "Hong Kong"], ["Ukraine", "Ukraine|Kiev|Kyiv"], ["Romania", "Romania|Bucharest"], ["Finland", "Finland|Helsinki"], ["China", "China|Beijing"]
  ].filter(([c]) => BK.places[c]).map(([c, words]) => [c, new RegExp("(?<![\\w-])(?:" + words + ")(?![\\w'’-])")]);
  const countryCache = {};
  function talkCountry(id) {
    if (id in countryCache) return countryCache[id];
    const hits = TALK_PLACES.filter(([, rx]) => rx.test(D.talks[id][0])).map(([c]) => c);
    return (countryCache[id] = hits.length === 1 ? hits[0] : null);
  }
  /* Talk rounds also get "where did she say this?" on the world map (ages 7 and up), for a sentence that doesn't name the place. */
  function withYears(qs, tier) {
    if (tier < 1) return qs;
    const rank = { decade: 0, puja: 1, order: 2, blank: 3 }, out = qs.slice(), used = new Set();
    const candidates = test => qs.map((q, i) => [q, i]).filter(([q, i]) => !used.has(i) && q.t && rank[q.type] != null && test(q)).sort((a, b) => rank[a[0].type] - rank[b[0].type]);
    const names = c => TALK_PLACES.find(([n]) => n === c)[1];
    for (const [q, i] of candidates(q => { const c = talkCountry(q.t); return c && !names(c).test(q.s); }).slice(0, tier >= 3 ? 2 : 1)) {
      used.add(i);
      const y = talkYear(q.t);
      out[i] = { type: "map", q: q.s, s: q.s, a: talkCountry(q.t), hint: y ? String(y) : "", t: q.t, at: q.at, l: q.l, n: q.n, tier: q.tier, id: q.id };
    }
    if (tier < 2) return out;
    for (const [q, i] of candidates(q => talkYear(q.t)).slice(0, tier >= 3 ? 2 : 1)) {
      used.add(i);
      const y = talkYear(q.t), pujas = D.talks[q.t][2];
      out[i] = { type: "year", q: q.s, s: q.s, a: String(y), ys: [y], t: q.t, at: q.at, l: q.l, n: q.n, tier: q.tier, id: q.id,
        hintText: pujas.length === 1 && pujas[0] !== "Other pujas" ? "At " + pujas[0] : null };
    }
    return out;
  }
  function roundFor(topic, tier) {
    if (topic.kind !== "books") return withYears(pickRound(topic, tier), tier);
    const qs = pickRound(topic, tier, null, ROUND_SIZE[tier] + (tier ? 2 : 0));
    // At least one map and one year question when the topic has them, in place of a "which part" or word question.
    for (const type of ["map", "year"]) {
      if (qs.some(q => q.type === type)) continue;
      const extra = poolFor(topic, tier).filter(q => q.type === type && !qs.includes(q));
      const out = qs.findIndex(q => q.type === "chapter") >= 0 ? qs.findIndex(q => q.type === "chapter") : qs.map(q => q.type).lastIndexOf("blank");
      if (extra.length && out >= 0) qs.splice(out, 1, sample(extra, 1)[0]);
    }
    return mixTypes(shuffle(qs), tier);
  }

  function startQuiz() {
    const qs = roundFor(state.topic, state.tier);
    quiz = { qs, i: 0, score: 0, results: [], topic: state.topic, tier: state.tier };
    location.hash = "#/quiz";
  }

  function blankedNode(text, fill) {
    const parts = text.split("_____");
    const frag = el("span");
    parts.forEach((p, i) => {
      frag.append(p);
      if (i < parts.length - 1) frag.append(el("span", { class: "blank" + (fill ? " filled" : ""), "aria-label": fill ? null : "blank" }, fill || "_____"));
    });
    return frag;
  }

  function renderQuiz() {
    if (!quiz) quiz = { qs: roundFor(state.topic, state.tier), i: 0, score: 0, results: [], topic: state.topic, tier: state.tier };
    if (!quiz.qs.length) { quiz = null; location.hash = "#/play"; return; }
    if (quiz.i >= quiz.qs.length) return renderResult();
    const q = quiz.qs[quiz.i];
    const tier = quiz.tier;
    const card = el("section", { class: "card" });
    const bar = el("div", { class: "quizbar nums" },
      el("span", {}, `Question ${quiz.i + 1} of ${quiz.qs.length}`),
      el("span", {}, `${quiz.score} correct`));
    const prog = el("div", { class: "progress", "aria-hidden": "true" }, el("i", { style: `width:${quiz.i / quiz.qs.length * 100}%` }));
    card.append(bar, prog, el("p", { class: "prompt" }, promptFor(q)));
    const reveal = el("div", { class: "reveal", hidden: true });

    const finish = (ok, chosen) => {
      if (ok) quiz.score++;
      quiz.results.push({ q, ok, chosen });
      bar.lastChild.textContent = `${quiz.score} correct`;
      showReveal(reveal, q, ok, chosen);
    };

    if (q.type === "letters") {
      // Spell the missing word from its own letters, shuffled.
      const saying = el("blockquote", { class: "saying" }, blankedNode(q.q));
      const letters = [...q.a.toUpperCase()];
      let pool = shuffle(letters.map((w, i) => ({ w, i })));
      if (pool.every((p, k) => p.i === k)) pool = pool.reverse();
      const built = [];
      const builtBox = el("div", { class: "words built letters", "aria-label": "Your word" });
      const poolBox = el("div", { class: "words pool letters", "aria-label": "Letters" });
      const check = el("button", { class: "btn accent", disabled: true }, "Check");
      const draw = () => {
        builtBox.replaceChildren(...built.map((p, k) => el("button", { class: "word", onclick: () => { built.splice(k, 1); pool.push(p); draw(); } }, p.w)));
        poolBox.replaceChildren(...pool.map((p, k) => el("button", { class: "word", onclick: () => { pool.splice(k, 1); built.push(p); draw(); } }, p.w)));
        check.disabled = pool.length > 0;
      };
      check.onclick = () => {
        const word = built.map(p => p.w).join("");
        const ok = word === q.a.toUpperCase();
        [...builtBox.children, ...poolBox.children].forEach(b => b.disabled = true);
        check.hidden = true;
        saying.replaceChildren(blankedNode(q.q, q.a));
        finish(ok, word);
      };
      draw();
      card.append(saying, builtBox, poolBox, el("div", { class: "row" }, check));
    } else if (q.type === "spot") {
      // The sentence with one word swapped for another of its kind: tap the word that doesn't belong.
      const [before, after] = q.q.split("_____");
      const shown = before + q.swap + after;
      const from = before.length, to = from + q.swap.length;
      let pos = 0;
      const tokens = shown.split(" ").map(w => { const t = { w, hit: pos < to && pos + w.length > from }; pos += w.length + 1; return t; });
      const box = el("blockquote", { class: "saying spot" });
      tokens.forEach(t => box.append(el("button", { class: "word", onclick: () => {
        [...box.children].forEach((b, j) => { b.disabled = true; if (tokens[j].hit) b.classList.add("right"); });
        if (!t.hit) box.children[tokens.indexOf(t)].classList.add("wrong");
        finish(t.hit, t.w);
      } }, t.w), " "));
      card.append(box);
    } else if (q.type === "map") {
      // A world map with numbered pins; tap a pin or its button.
      const opts = optionsFor(q, tier);
      card.append(el("blockquote", { class: "saying", lang: q.l || null }, q.q), q.hint ? el("p", { class: "muted" }, q.aw ? "In " + q.hint : "Said in " + q.hint) : null);
      const { svg, pins } = mapSVG(opts);
      const box = el("div", { class: "answers map-answers" });
      const choose = k => {
        const ok = opts[k] === q.a;
        [...box.children].forEach((b, j) => { b.disabled = true; b.classList.add(opts[j] === q.a ? "right" : j === k ? "wrong" : "dim"); });
        pins.forEach((g, j) => { g.classList.add(opts[j] === q.a ? "right" : j === k ? "wrong" : "dim"); g.removeAttribute("tabindex"); });
        finish(ok, opts[k]);
      };
      pins.forEach((g, k) => {
        g.setAttribute("tabindex", "0"); g.setAttribute("role", "button");
        g.addEventListener("click", () => { if (!box.children[k].disabled) choose(k); });
        g.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && !box.children[k].disabled) { e.preventDefault(); choose(k); } });
      });
      opts.forEach((c, k) => box.append(el("button", { class: "answer", style: "--tile:" + TILE_COLORS[k % 4], onclick: () => choose(k) }, el("span", { class: "key" }, k + 1), el("span", {}, c))));
      card.append(el("div", { class: "mapwrap" }, svg), box);
    } else if (q.type === "year") {
      // Slide to the year; within a year counts.
      const hintText = q.hintText || (q.hint ? (q.aw ? q.hint : "Said at " + q.hint) : null);
      card.append(el("blockquote", { class: "saying", lang: q.l || null }, q.q), hintText ? el("p", { class: "muted" }, hintText) : null);
      let v = 1990;
      const show = el("output", { class: "year-show nums", "aria-live": "polite" }, String(v));
      const range = el("input", { type: "range", class: "year-range", min: YEAR_MIN, max: YEAR_MAX, step: 1, value: v, "aria-label": "Year" });
      const set = n => { v = Math.max(YEAR_MIN, Math.min(YEAR_MAX, n)); range.value = v; show.textContent = v; };
      range.addEventListener("input", () => set(+range.value));
      const check = el("button", { class: "btn accent" }, "Check");
      check.onclick = () => {
        const off = Math.min(...q.ys.map(y => Math.abs(y - v)));
        range.disabled = true; check.hidden = true; [...card.querySelectorAll(".year-step")].forEach(b => b.disabled = true);
        finish(off <= 1, String(v));
      };
      card.append(el("div", { class: "year-pick" },
        show,
        el("div", { class: "row year-row" },
          el("button", { class: "btn ghost small year-step", "aria-label": "One year earlier", onclick: () => set(v - 1) }, "−"),
          range,
          el("button", { class: "btn ghost small year-step", "aria-label": "One year later", onclick: () => set(v + 1) }, "+")),
        el("div", { class: "spread muted nums year-ends" }, el("span", {}, YEAR_MIN), el("span", {}, YEAR_MAX))),
        el("div", { class: "row" }, check));
    } else if (q.type === "match") {
      // Three lines, three words: tap a line, then the word that fills it.
      const words = shuffle(q.items.map(it => it.a));
      const pick = q.items.map(() => null);
      let sel = 0;
      const lines = el("div", { class: "match-lines" });
      const wordBox = el("div", { class: "words pool" });
      const check = el("button", { class: "btn accent", disabled: true }, "Check");
      const draw = () => {
        lines.replaceChildren(...q.items.map((it, k) => el("button", {
          class: "match-line" + (k === sel ? " on" : ""), "aria-pressed": String(k === sel),
          onclick: () => { if (pick[k] != null) pick[k] = null; sel = k; draw(); }
        }, el("b", {}, k + 1 + ". "), blankedNode(it.q, pick[k]))));
        wordBox.replaceChildren(...words.map(w => el("button", {
          class: "word", disabled: pick.includes(w) || null,
          onclick: () => { pick[sel] = w; const free = pick.indexOf(null); sel = free < 0 ? sel : free; draw(); }
        }, w)));
        check.disabled = pick.includes(null);
      };
      check.onclick = () => {
        const ok = q.items.every((it, k) => pick[k] === it.a);
        lines.replaceChildren(...q.items.map((it, k) => el("div", { class: "match-line " + (pick[k] === it.a ? "right" : "wrong") }, el("b", {}, k + 1 + ". "), blankedNode(it.q, it.a))));
        wordBox.remove(); check.hidden = true;
        finish(ok, pick.join(", "));
      };
      draw();
      card.append(lines, wordBox, el("div", { class: "row" }, check));
    } else if (q.type === "order") {
      const words = q.s.split(" ");
      let pool = shuffle(words.map((w, i) => ({ w, i })));
      if (pool.every((p, k) => p.i === k)) pool = pool.reverse();
      const built = [];
      const builtBox = el("div", { class: "words built", "aria-label": "Your sentence" });
      const poolBox = el("div", { class: "words pool", "aria-label": "Her words, shuffled" });
      const check = el("button", { class: "btn accent", disabled: true }, "Check");
      const draw = () => {
        builtBox.replaceChildren(...built.map((p, k) => el("button", { class: "word", onclick: () => { built.splice(k, 1); pool.push(p); draw(); } }, p.w)));
        poolBox.replaceChildren(...pool.map((p, k) => el("button", { class: "word", onclick: () => { pool.splice(k, 1); built.push(p); draw(); } }, p.w)));
        check.disabled = pool.length > 0;
      };
      check.onclick = () => {
        const ok = built.map(p => p.w).join(" ") === q.s;
        [...builtBox.children, ...poolBox.children].forEach(b => b.disabled = true);
        check.hidden = true;
        finish(ok, built.map(p => p.w).join(" "));
      };
      draw();
      card.append(builtBox, poolBox, el("div", { class: "row" }, check));
    } else {
      const saying = el("blockquote", { class: "saying" + (tier === 0 ? " big" : "") }, q.type === "blank" ? blankedNode(q.q) : q.s);
      card.append(saying);
      if (canSpeak()) card.append(el("div", { class: "row" }, el("button", { class: "btn ghost small", onclick: () => speak(q.type === "blank" ? q.q : q.s, q.l) }, "🔊 Read aloud")));
      const opts = optionsFor(q, tier);
      const box = el("div", { class: "answers" + (opts.length === 2 ? " two" : "") });
      opts.forEach((o, k) => {
        const tile = q.type === "blank" && q.g === "chakra" && CHAKRA_COLOR[o] ? CHAKRA_COLOR[o] : TILE_COLORS[k % 4];
        box.append(el("button", {
          class: "answer", style: "--tile:" + tile,
          onclick: () => {
            const ok = o === q.a;
            [...box.children].forEach((b, j) => {
              b.disabled = true;
              if (opts[j] === q.a) b.classList.add("right");
              else if (j === k) b.classList.add("wrong");
              else b.classList.add("dim");
            });
            if (q.type === "blank") saying.replaceChildren(blankedNode(q.q, q.a));
            finish(ok, o);
          }
        }, el("span", { class: "key" }, k + 1), el("span", {}, o)));
      });
      card.append(box);
    }
    card.append(reveal);
    setMain(card);
    keyHandler = e => {
      if (!reveal.hidden && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); next(); return; }
      if (reveal.hidden && /^[1-4]$/.test(e.key)) { const b = card.querySelectorAll(".answer")[+e.key - 1]; if (b && !b.disabled) b.click(); }
    };
  }

  function sourceBlock(q) {
    if (q.b) {
      const b = BK.books[q.b];
      return el("div", { class: "source" },
        el("b", {}, b.title),
        el("span", { class: "muted nums" }, [BK.topics[q.x], "page " + q.p].join(" · ")),
        el("div", { class: "row" }, el("a", { class: "btn small", href: bookHref(q.b, q.p, q.id) }, "Read this page")));
    }
    const t = talk(q.t);
    return el("div", { class: "source" },
      el("b", {}, t.title),
      el("span", { class: "muted nums" }, [niceDate(t.date) || "Date unknown", "at " + fmtTime(q.at)].join(" · ")),
      el("div", { class: "row" },
        el("a", { class: "btn small", href: ytLink(q.t, q.at), "data-ext": "" }, "▶ Watch this moment"),
        el("a", { class: "btn ghost small", href: talkHref(q.t, q.l, q.at) }, "Read the full talk")));
  }

  function showReveal(box, q, ok, chosen) {
    const right = q.type === "order" || q.type === "match" ? "" : q.a;
    const exact = q.type === "year" && q.ys.includes(+chosen);
    const wrong = q.type === "year" ? `It was ${q.a}. You chose ${chosen}` : q.type === "spot" ? `The changed word was “${q.swap}”. The book says “${q.a}”` : q.type === "match" ? "Here are the right words" : right ? `The answer is “${right}”` : q.b ? "Here is how the book says it" : "Here is how she said it";
    box.replaceChildren(
      el("div", { class: "verdict " + (ok ? "ok" : "no") }, ok ? (quiz.tier === 0 ? "Yes! Well done!" : q.type === "year" ? (exact ? `Right! ${q.a}` : `Close enough! It was ${q.a}`) : q.type === "spot" ? `Right! The book says “${q.a}”` : "Right!") : wrong),
      ...(q.type === "match" ? q.items.flatMap(it => [el("blockquote", { class: "quote book" }, it.s), sourceBlock(it)]) : [el("blockquote", { class: "quote" + (q.b ? " book" : "") }, q.s), sourceBlock(q)]),
      el("div", { class: "row" }, el("button", { class: "btn accent", onclick: next, autofocus: true }, quiz.i + 1 < quiz.qs.length ? "Next question" : "See my result")));
    box.hidden = false;
    box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    const b = box.querySelector(".btn.accent"); if (b) b.focus({ preventScroll: true });
  }

  function next() { quiz.i++; renderQuiz(); window.scrollTo({ top: 0 }); }

  function renderResult() {
    if (!quiz.counted) { quiz.counted = true; count("quiz"); }
    const n = quiz.qs.length, c = quiz.score;
    const stars = c / n >= 0.8 ? 3 : c / n >= 0.5 ? 2 : 1;
    const key = quiz.topic.kind + "|" + quiz.topic.name + "|" + quiz.tier;
    const best = store.get("best", {});
    if (!best[key] || stars > best[key]) { best[key] = stars; store.set("best", best); }
    const missed = quiz.results.filter(r => !r.ok).flatMap(r => r.q.type === "match" ? r.q.items.map(q => ({ q })) : [r]);
    setMain(
      el("section", { class: "card", style: "justify-items:center;text-align:center" },
        el("p", { class: "label" }, `${quiz.topic.name} · ages ${AGES[quiz.tier]}`),
        el("div", { class: "stars", "aria-label": `${stars} of 3 stars` }, [1, 2, 3].map(s => el("span", { class: s <= stars ? "on" : "" }, "★"))),
        el("div", { class: "score" }, `${c} / ${n}`),
        el("p", {}, stars === 3 ? "Beautiful. You know her words well." : stars === 2 ? "Well done. Another round will make it stronger." : "A good start. Read the talks and try again."),
        el("div", { class: "row", style: "justify-content:center" },
          el("button", { class: "btn accent", onclick: startQuiz }, "Play again"),
          el("a", { class: "btn ghost", href: "#/play" }, "Change topic"),
          el("a", { class: "btn ghost", href: "#/print" }, "Print this topic"))),
      missed.length ? el("section", { class: "review" },
        el("h2", {}, quiz.topic.kind === "books" ? "Lines to remember" : "Her words to remember"),
        missed.map(r => el("div", { class: "item" },
          el("blockquote", { class: "quote" + (r.q.b ? " book" : "") }, r.q.s),
          el("span", { class: "muted" }, srcText(r.q)),
          r.q.b ? el("div", { class: "row" }, el("a", { href: bookHref(r.q.b, r.q.p, r.q.id) }, "Read this page"))
            : el("div", { class: "row" }, el("a", { href: ytLink(r.q.t, r.q.at), "data-ext": "" }, "Watch"), el("a", { href: talkHref(r.q.t, r.q.l, r.q.at) }, "Read"))))) : null
    );
  }

  /* -------------------------------------------------------------- talks */
  function talkTags(t) { return [...(t.langs[0] !== "en" ? [LANG_LABEL[t.langs[0]]] : []), ...t.pujas, ...t.events.filter(e => e !== "Other talks"), ...t.chakras.map(c => c + " chakra")].join(" · "); }

  function renderTalks(kind, name) {
    const box = el("section", { class: "card" });
    const search = el("input", { class: "search", id: "talk-search", type: "search", placeholder: "Search talk titles, places, years…", "aria-label": "Search talks" });
    const list = el("div", { class: "talklist" });
    const kindSeg = el("div", { class: "seg", role: "group", "aria-label": "Group talks by" });
    [["pujas", "Pujas"], ["events", "Events"], ["chakras", "Chakras"]].forEach(([k, l]) => kindSeg.append(el("button", { "aria-pressed": String((kind || "pujas") === k), onclick: () => { location.hash = "#/talks/" + k; } }, l)));
    const kindNow = kind || "pujas";
    const talkLang = store.get("talkLang", "all");
    const langSeg = el("div", { class: "seg langs", role: "group", "aria-label": "Language" });
    [["all", "All"], ...LANGS.map(([k, l]) => [k, l])].forEach(([k, l]) => langSeg.append(el("button", { lang: k === "all" ? null : k, "aria-pressed": String(talkLang === k), onclick: () => { store.set("talkLang", k); renderTalks(kind, name); } }, l)));
    const ids = Object.keys(D.talks).filter(id => talkLang === "all" || (D.talks[id][5] || ["en"])[0] === talkLang);
    const groupChips = el("div", { class: "chips" });
    D.categories[kindNow].forEach(g => {
      const idx = { pujas: 2, events: 3, chakras: 4 }[kindNow];
      const n = ids.filter(id => D.talks[id][idx].includes(g)).length;
      if (!n && g !== name) return;
      groupChips.append(el("a", { class: "chip", href: `#/talks/${kindNow}/${encodeURIComponent(g)}`, "aria-pressed": String(g === name) },
        kindNow === "chakras" ? el("span", { class: "dot", style: "--dot:" + CHAKRA_COLOR[g] }) : null, g, el("small", {}, n)));
    });
    const draw = () => {
      const term = search.value.trim().toLowerCase();
      const idx = { pujas: 2, events: 3, chakras: 4 }[kindNow];
      let rows = ids.map(talk).filter(t => (!name || D.talks[t.id][idx].includes(name)) && (!term || (t.title + " " + t.date).toLowerCase().includes(term)));
      rows.sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999") || a.title.localeCompare(b.title));
      const shown = rows.slice(0, 300);
      list.replaceChildren(
        el("p", { class: "muted nums" }, `${rows.length.toLocaleString()} talks` + (rows.length > shown.length ? ` · showing first ${shown.length}, search to narrow` : "")),
        ...shown.map(t => el("a", { class: "talk", href: `#/talk/${t.id}` },
          el("span", { class: "date" }, t.date || "Date unknown"),
          el("span", {}, el("span", { class: "t" }, t.title), el("br"), el("span", { class: "tags" }, talkTags(t))),
          el("span", { class: "muted", "aria-hidden": "true" }, "›"))));
    };
    search.addEventListener("input", draw);
    box.append(el("div", { class: "spread" }, el("h2", {}, name || "All talks"), kindSeg), el("div", { class: "spread" }, el("span", { class: "muted" }, "Language she spoke"), langSeg), groupChips, search, list);
    setMain(
      el("section", { class: "intro" },
        el("p", { class: "label" }, `${ids.length.toLocaleString()} talks · ` + (talkLang === "all" ? "English, हिंदी, मराठी" : LANG_LABEL[talkLang])),
        el("h1", {}, "Shri Mataji's talks"),
        el("p", {}, "Grouped by puja, event, the chakras she speaks about most, and the language she spoke. Every talk opens exactly as captioned, line by line, with a link to each moment of the video.")),
      bookCard(),
      box);
    draw();
  }

  const talkCache = {};
  window.SY_TALK = (id, cues) => { talkCache[id] = cues; const w = talkWaiters[id]; if (w) { w.forEach(f => f(cues)); delete talkWaiters[id]; } };
  const talkWaiters = {};
  function loadTalk(id) {
    return new Promise((resolve, reject) => {
      if (talkCache[id]) return resolve(talkCache[id]);
      (talkWaiters[id] = talkWaiters[id] || []).push(resolve);
      const s = document.createElement("script");
      s.src = "talks/" + encodeURIComponent(id) + ".js";
      s.onerror = () => reject(new Error("missing"));
      document.head.append(s);
    });
  }

  async function renderTalk(id, at, lang) {
    if (!D.talks[id]) { setMain(el("p", {}, "This talk is not in the collection.")); return; }
    count("talk");
    const t = talk(id);
    if (!t.langs.includes(lang)) lang = t.langs[0];
    const original = lang === t.langs[0];
    const switcher = t.langs.length > 1 ? el("div", { class: "seg langs", role: "group", "aria-label": "Caption language" },
      ...t.langs.map((k, i) => el("button", { lang: k, "aria-pressed": String(k === lang), onclick: () => { location.hash = `#/talk/${id}${k === t.langs[0] ? "" : "~" + k}${at != null ? "@" + at : ""}`; } },
        i === 0 ? LANG_LABEL[k] + " · her words" : LANG_LABEL[k] + " translation"))) : null;
    const reader = el("div", { class: "reader" }, el("p", { class: "muted" }, "Loading the captions…"));
    const find = el("input", { class: "search", type: "search", id: "in-talk-search", placeholder: "Find words in this talk", "aria-label": "Find words in this talk" });
    const qn = Q.filter(q => q.t === id).length;
    const notice = original
      ? "These are the caption lines exactly as they appear in the caption file. Tap a time to hear that moment."
      : `This is the ${{ en: "English", hi: "Hindi", mr: "Marathi" }[lang]} translation from the caption file. Shri Mataji gave this talk in ${{ en: "English", hi: "Hindi", mr: "Marathi" }[t.langs[0]]}; choose ${LANG_LABEL[t.langs[0]]} for her own words.`;
    setMain(
      el("section", { class: "intro" },
        el("p", { class: "label" }, [niceDate(t.date) || "Date unknown", talkTags(t)].filter(Boolean).join(" · ")),
        el("h1", { style: "font-size:clamp(1.5rem,4vw,2.1rem)" }, t.title),
        el("div", { class: "row" },
          el("a", { class: "btn accent small", href: ytLink(id, at), "data-ext": "" }, "▶ Watch on YouTube"),
          el("a", { class: "btn ghost small", href: "#/talks" }, "All talks"),
          qn ? el("span", { class: "muted" }, `${qn} quiz questions come from this talk`) : null)),
      switcher,
      el("p", { class: "notice" + (original ? "" : " warn") }, notice),
      find,
      el("section", { class: "card" }, reader));
    let cues;
    try { cues = await loadTalk(lang === "en" ? id : id + "." + lang); }
    catch (e) { reader.replaceChildren(el("p", {}, "The captions for this talk could not be loaded.")); return; }
    let target = null;
    const rows = cues.map(([s, lines]) => {
      const row = el("div", { class: "cue", "data-s": s },
        el("a", { href: ytLink(id, s), "data-ext": "", "aria-label": "Watch from " + fmtTime(s) }, fmtTime(s)),
        el("p", { lang }, lines.join("\n")));
      if (at != null && target == null && s >= at) target = row;
      return row;
    });
    reader.replaceChildren(...rows);
    if (target) { target.classList.add("hl"); if (target.nextSibling) target.nextSibling.classList.add("hl"); setTimeout(() => target.scrollIntoView({ block: "center" }), 50); }
    find.addEventListener("input", () => {
      const term = find.value.trim();
      const rx = term.length > 1 ? new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi") : null;
      let first = null;
      rows.forEach((row, i) => {
        const p = row.lastChild; const txt = vtt(cues[i][1].join("\n"));
        if (rx && rx.test(txt)) {
          rx.lastIndex = 0;
          p.replaceChildren(); let last = 0;
          txt.replace(rx, (m, off) => { p.append(txt.slice(last, off), el("mark", {}, m)); last = off + m.length; return m; });
          p.append(txt.slice(last));
          if (!first) first = row;
        } else if (p.querySelector("mark")) p.textContent = txt;
      });
      if (first) first.scrollIntoView({ block: "center" });
    });
  }

  /* -------------------------------------------------------------- books */
  const bookCache = {}, bookWaiters = {};
  window.SY_BOOK = (id, pages) => { bookCache[id] = pages; (bookWaiters[id] || []).forEach(f => f(pages)); delete bookWaiters[id]; };
  function loadBook(id) {
    return new Promise((resolve, reject) => {
      if (bookCache[id]) return resolve(bookCache[id]);
      (bookWaiters[id] = bookWaiters[id] || []).push(resolve);
      const s = document.createElement("script");
      s.src = "books/" + encodeURIComponent(id) + ".js";
      s.onerror = () => reject(new Error("missing"));
      document.head.append(s);
    });
  }
  const quizOn = (b, name) => { state.topicKind = "books"; state.topic = { kind: "books", name }; saveState(); startQuiz(); };

  function bookCard() {
    const ids = Object.keys(BK.books);
    if (!ids.length) return null;
    return el("section", { class: "card" },
      el("div", { class: "spread" }, el("h2", {}, "Books"), el("span", { class: "muted" }, "Read page by page, or play a quiz")),
      ...ids.map(id => { const b = BK.books[id]; const n = Q.filter(q => q.b === id).length;
        return el("a", { class: "talk", href: "#/book/" + id },
          el("span", { class: "date" }, b.pages + " pages"),
          el("span", {}, el("span", { class: "t" }, b.title), el("br"), el("span", { class: "tags" }, b.by + ` · ${n.toLocaleString()} quiz questions`)),
          el("span", { class: "muted", "aria-hidden": "true" }, "›")); }));
  }

  async function renderBook(id, page, qid) {
    const b = BK.books[id];
    if (!b) { setMain(el("p", {}, "This book is not in the collection.")); return; }
    if (!page) {
      // Contents, and a quiz for each part.
      const topicStart = Object.fromEntries(b.topics.map(([t, p]) => [p, t]));
      setMain(
        el("section", { class: "intro" },
          el("p", { class: "label" }, `${b.pages} pages · ${b.by}`),
          el("h1", {}, b.title),
          el("p", {}, "The book page by page, as printed. Every quiz question from it shows its page, so you can read the whole passage."),
          el("div", { class: "row" },
            el("button", { class: "btn accent", onclick: () => quizOn(id, b.title) }, "Quiz on the whole book"),
            el("a", { class: "btn ghost", href: bookHref(id, b.contents[0][1]) }, "Start reading"))),
        el("section", { class: "card" },
          el("h2", {}, "Contents"),
          el("div", { class: "talklist" }, ...b.contents.map(([t, p]) => {
            const topic = topicStart[p];
            return el("div", { class: "toc-row" },
              el("span", { class: "date" }, "p. " + p),
              el("a", { href: bookHref(id, p) }, el("span", { class: "t" }, t)),
              topic && countFor({ kind: "books", name: topic }, state.tier) >= 4 ? el("button", { class: "btn ghost small", onclick: () => quizOn(id, topic), "aria-label": "Quiz on " + topic }, "Quiz") : null);
          }))));
      return;
    }
    const reader = el("div", { class: "reader book" }, el("p", { class: "muted" }, "Loading the book…"));
    const pg = +page, prev = pg - 1, next = pg + 1;
    const chapter = b.contents.filter(([, p]) => p <= pg).pop();
    const topic = (b.topics.filter(([, p]) => p <= pg).pop() || [])[0];
    const nav = () => el("div", { class: "row spread" },
      pg > b.contents[0][1] ? el("a", { class: "btn ghost small", href: bookHref(id, prev) }, "‹ Page " + prev) : el("span"),
      el("a", { class: "btn ghost small", href: "#/book/" + id }, "Contents"),
      pg < b.pages ? el("a", { class: "btn ghost small", href: bookHref(id, next) }, "Page " + next + " ›") : el("span"));
    setMain(
      el("section", { class: "intro" },
        el("p", { class: "label" }, [b.title, chapter ? chapter[0] : null].filter(Boolean).join(" · ")),
        el("h1", { style: "font-size:clamp(1.5rem,4vw,2.1rem)" }, "Page " + pg)),
      nav(),
      el("section", { class: "card" }, reader),
      topic && countFor({ kind: "books", name: topic }, state.tier) >= 4 ? el("div", { class: "row" }, el("button", { class: "btn accent", onclick: () => quizOn(id, topic) }, "Quiz on " + topic)) : null,
      nav());
    let pages;
    try { pages = await loadBook(id); }
    catch (e) { reader.replaceChildren(el("p", {}, "The book could not be loaded.")); return; }
    const paras = pages[pg] || [];
    const mark = qid != null && Q[qid] && Q[qid].b === id ? (Q[qid].type === "match" ? null : Q[qid].s) : null;
    let hl = null;
    reader.replaceChildren(...(paras.length ? paras.map(t => {
      const pEl = el("p", {});
      const at = mark ? t.indexOf(mark) : -1;
      if (at < 0) pEl.append(t);
      else { hl = el("mark", {}, mark); pEl.append(t.slice(0, at), hl, t.slice(at + mark.length)); }
      return pEl;
    }) : [el("p", { class: "muted" }, "This page has pictures or a table only. See the printed book.")]));
    if (hl) setTimeout(() => hl.scrollIntoView({ block: "center" }), 50);
  }

  /* -------------------------------------------------------------- about */
  function renderAbout() {
    const nq = Q.length, nt = Object.keys(D.talks).length;
    const theme = store.get("theme", "system");
    const themeSeg = el("div", { class: "seg", role: "group", "aria-label": "Colour theme" });
    [["system", "Automatic"], ["light", "Light"], ["dark", "Dark"]].forEach(([k, l]) => themeSeg.append(el("button", { "aria-pressed": String(theme === k), onclick: () => { store.set("theme", k); applyTheme(); renderAbout(); } }, l)));
    setMain(
      el("section", { class: "intro" }, el("p", { class: "label" }, "About"), el("h1", {}, "Her words, unchanged")),
      el("section", { class: "card" },
        el("p", {}, `Little Lotus is built from the caption files of ${nt.toLocaleString()} talks of Shri Mataji Nirmala Devi, in English, Hindi and Marathi. It holds ${nq.toLocaleString()} questions.`),
        el("p", {}, "Hindi and Marathi questions come only from talks she gave in those languages. When a caption file is a translation of a talk she gave in another language, it is labelled as a translation and no questions are made from it."),
        el("p", {}, "Nothing she said has been rewritten, summarised or corrected. Each question takes one of her sentences exactly as captioned, joining caption lines with a single space. It either hides one word behind a blank, or shows the sentence's own words shuffled. When you answer, the full sentence appears unchanged, with the talk, date and moment of the video."),
        el("p", {}, "Talks are grouped by the puja or event named in the video title, and by the chakras she names most often in the captions. A computer program does all of this; no AI wrote or edited any text."),
        ...Object.values(BK.books).map(bk => el("p", {}, el("strong", {}, bk.title), ` (${bk.by.charAt(0).toLowerCase() + bk.by.slice(1)}) adds ${BK.questions.filter(q => BK.books[q.b] === bk).length.toLocaleString()} questions, with its permission. They follow the same rule: one sentence of the book exactly as printed, with one word hidden or the words shuffled, and the page it is on. Some book rounds also ask you to spell the missing word, spot a word that was changed, or match lines with their words; the answer always shows the book's own sentence.`)),
        el("p", { class: "muted" }, `Question bank built ${D.built}. Captions come from the public caption collection for Shri Mataji's talk videos. The accuracy of each caption is the responsibility of its transcribers.`)),
      el("section", { class: "card" }, el("div", { class: "spread" }, el("h3", {}, "Colour theme"), themeSeg)),
      el("section", { class: "card" },
        el("h3", {}, "Developer"),
        el("p", {}, "Little Lotus was developed by ", el("strong", {}, "Sahaj Balgunde"), "."),
        el("ul", { class: "dev-links" },
          [["Website", "https://sahajbalgunde.com/", "sahajbalgunde.com"],
           ["GitHub", "https://github.com/sahajisy", "github.com/sahajisy"],
           ["LinkedIn", "https://in.linkedin.com/in/sahaj-balgunde", "linkedin.com/in/sahaj-balgunde"]]
            .map(([label, href, text]) => el("li", {}, el("span", { class: "muted" }, label + ": "), el("a", { href, "data-ext": true, target: "_blank", rel: "noopener" }, text)))),
        el("p", { class: "muted" }, `Version ${APP_VERSION}`)),
      el("section", { class: "card" },
        el("div", { class: "spread" },
          el("div", {}, el("h3", {}, "Feedback"), el("p", { class: "muted" }, "Tell us what you like and what could be better. It goes straight to the developer.")),
          el("a", { class: "btn accent", href: "#/feedback" }, "Give feedback"))),
      el("section", { class: "card" },
        el("h3", {}, "Project Restore Shri Ganesha"),
        el("p", {}, "Little Lotus is an initiative of Project Restore Shri Ganesha.")));
  }

  /* ----------------------------------------------------------- feedback */
  // Sent to feedback.php on the website, which emails it to the developer. The Android app runs from its
  // own files, so it sends to the website's address; it needs internet for this one screen.
  const FEEDBACK_URL = /^https?:$/.test(location.protocol) ? "feedback.php" : "https://little-lotus.sahajbalgunde.com/feedback.php";

  /* ------------------------------------------------------------ counting */
  // Anonymous daily totals (stats.php): one word per thing that happened, nothing about who.
  // Counted from the website and the Android app only, never from a local copy opened as a file.
  const STATS_URL = /^https?:$/.test(location.protocol) ? "stats.php" : "https://little-lotus.sahajbalgunde.com/stats.php";
  const counting = /^https?:$/.test(location.protocol) || !!window.Android;
  function count(e, v) {
    if (!counting) return;
    try {
      const body = new URLSearchParams({ a: "hit", e, v: String(v || 1) });
      if (navigator.sendBeacon && navigator.sendBeacon(STATS_URL, body)) return;
      fetch(STATS_URL, { method: "POST", body, keepalive: true }).catch(() => {});
    } catch (err) { /* counting must never get in the way */ }
  }
  const RATING_WORDS = ["", "Don't like it", "Not really", "It's okay", "Like it", "Love it"];

  // Bot check without third parties: the server hands out a signed ticket when the form opens, and the
  // browser finds a number so that sha256(ticket + ":" + number) starts with `bits` zero bits. It takes
  // about a second on a phone and runs in small steps while the person types.
  // Compact SHA-256 for short ASCII strings (the ticket and a number). Returns hex.
  function sha256hex(str) {
    const K = sha256hex.K || (sha256hex.K = (() => { const k = [], isPrime = n => { for (let i = 2; i * i <= n; i++) if (n % i === 0) return false; return true; };
      for (let n = 2, c = 0; c < 64; n++) if (isPrime(n)) { k.push((Math.pow(n, 1 / 3) % 1) * 4294967296 | 0); c++; } return k; })());
    const bytes = []; for (let i = 0; i < str.length; i++) bytes.push(str.charCodeAt(i) & 255);
    const bitLen = bytes.length * 8; bytes.push(0x80); while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 255);
    let h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const w = new Array(64), rot = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < bytes.length; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = (bytes[off + 4 * i] << 24) | (bytes[off + 4 * i + 1] << 16) | (bytes[off + 4 * i + 2] << 8) | bytes[off + 4 * i + 3];
      for (let i = 16; i < 64; i++) { const s0 = rot(w[i - 15], 7) ^ rot(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rot(w[i - 2], 17) ^ rot(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
      let [a, b, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        const t1 = (hh + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h = [h[0] + a, h[1] + b, h[2] + c, h[3] + d, h[4] + e, h[5] + f, h[6] + g, h[7] + hh].map(x => x | 0);
    }
    return h.map(x => (x >>> 0).toString(16).padStart(8, "0")).join("");
  }
  const leadingZeroBits = hex => { let n = 0; for (const ch of hex) { const v = parseInt(ch, 16); if (v === 0) { n += 4; continue; } return n + Math.clz32(v) - 28; } return n; };
  function getTicket() {
    const asked = Date.now();
    return fetch(FEEDBACK_URL + "?a=ticket", { cache: "no-store" }).then(r => r.json()).then(({ ticket, bits }) => new Promise(done => {
      let nonce = 0;
      const step = () => {
        for (let i = 0; i < 3000; i++, nonce++) if (leadingZeroBits(sha256hex(ticket + ":" + nonce)) >= bits) return done({ ticket, nonce, asked });
        setTimeout(step, 0);
      };
      step();
    }));
  }

  function renderFeedback() {
    let rating = 0;
    let work = getTicket(); work.catch(() => {}); // start straight away, while the form is being filled in
    const stars = el("div", { class: "star-pick", role: "radiogroup", "aria-label": "Your rating" });
    const word = el("span", { class: "muted" }, "Tap a star");
    const drawStars = () => {
      stars.replaceChildren(...[1, 2, 3, 4, 5].map(n => el("button", {
        type: "button", role: "radio", "aria-checked": String(n === rating), "aria-label": `${n} star${n > 1 ? "s" : ""}: ${RATING_WORDS[n]}`,
        class: n <= rating ? "on" : "", onclick: () => { rating = n; drawStars(); word.textContent = RATING_WORDS[n]; status.textContent = ""; }
      }, "★")));
    };
    drawStars();
    const field = (label, input) => el("label", { class: "field" }, el("span", {}, label), input);
    const like = el("textarea", { rows: "4", maxlength: "2000" });
    const better = el("textarea", { rows: "4", maxlength: "2000" });
    const name = el("input", { type: "text", maxlength: "60", autocomplete: "given-name" });
    const email = el("input", { type: "email", maxlength: "120", autocomplete: "email", inputmode: "email" });
    const trap = el("input", { type: "text", name: "company", tabindex: "-1", autocomplete: "off", "aria-hidden": "true", class: "trap" });
    const status = el("p", { role: "status", class: "feedback-status" });
    const send = el("button", { class: "btn accent", type: "submit" }, "Send feedback");
    const form = el("form", { class: "card feedback", onsubmit: async e => {
      e.preventDefault();
      if (!rating) { status.textContent = "Please choose a rating first: tap a star."; stars.querySelector("button").focus(); return; }
      send.disabled = true; status.textContent = "Sending…";
      const attempt = async () => {
        let w;
        try { w = await work; } catch (err) { work = getTicket(); work.catch(() => {}); w = await work; }
        const wait = 4000 - (Date.now() - w.asked); // the server accepts a ticket once it is a few seconds old
        if (wait > 0) await new Promise(t => setTimeout(t, wait));
        work = getTicket(); work.catch(() => {}); // each ticket works once; have the next one ready
        return fetch(FEEDBACK_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ rating, like: like.value, better: better.value, name: name.value, email: email.value, company: trap.value,
            where: window.Android ? "Android app" : "Website", version: APP_VERSION, ticket: w.ticket, nonce: w.nonce }) }).then(x => x.json());
      };
      try {
        let r = await attempt();
        if (r.error === "ticket" || r.error === "early" || r.error === "work") r = await attempt(); // e.g. the server restarted: once more
        if (r.ok) {
          count("feedback");
          setMain(el("section", { class: "card", style: "justify-items:center;text-align:center" },
            el("div", { class: "stars", "aria-hidden": "true" }, [1, 2, 3, 4, 5].map(n => el("span", { class: n <= rating ? "on" : "" }, "★"))),
            el("h1", {}, "Thank you!"),
            el("p", {}, "Your feedback has been sent. It helps make Little Lotus better for everyone."),
            el("a", { class: "btn accent", href: "#/play" }, "Back to Play")));
          window.scrollTo({ top: 0 });
          return;
        }
        status.textContent = { email: "That email address doesn't look right. Check it, or leave it empty.", busy: "You've sent several messages in the last hour. Please try again later." }[r.error]
          || "Sorry, it couldn't be sent. Please try again in a moment.";
      } catch (err) {
        status.textContent = "Couldn't send it. Check your internet connection and try again. Your words are still here.";
      }
      send.disabled = false;
    } },
      el("div", { class: "field" }, el("span", {}, "How much do you enjoy Little Lotus?"), el("div", { class: "row" }, stars, word)),
      field("What do you like?", like),
      field("What should be better? Is anything not working?", better),
      field("Your name (optional)", name),
      field("Email (optional, only if you'd like a reply)", email),
      trap,
      el("div", { class: "row" }, send),
      status,
      el("p", { class: "muted small" }, "Your feedback is emailed to the developer and used only to improve Little Lotus. ",
        el("a", { href: "https://sahajbalgunde.com/little-lotus-privacy/", "data-ext": "", target: "_blank", rel: "noopener" }, "Privacy policy")));
    setMain(
      el("section", { class: "intro" }, el("p", { class: "label" }, "Feedback"), el("h1", {}, "Tell us what you think"),
        el("p", {}, "Little Lotus is a small offering, made with love. Your thoughts help make it better for children and families everywhere.")),
      form);
  }

  function applyTheme() {
    const t = store.get("theme", "system");
    if (t === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", t);
  }

  /* ------------------------------------------------------------- router */
  let keyHandler = null;
  document.addEventListener("keydown", e => { if (keyHandler && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) keyHandler(e); });

  function route() {
    keyHandler = null;
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    const h = location.hash.replace(/^#\/?/, "");
    const [page, ...rest] = h.split("/");
    const tab = { "": "play", play: "play", quiz: "play", group: "play", talks: "talks", talk: "talks", book: "talks", print: "print", about: "about", feedback: "about" }[page] || "play";
    document.querySelectorAll("[data-tab]").forEach(a => { if (a.dataset.tab === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    if (page === "quiz") renderQuiz();
    else if (page === "talks") renderTalks(rest[0], rest[1] ? decodeURIComponent(rest[1]) : null);
    else if (page === "talk") { const [ref, at] = (rest.join("/") || "").split("@"); const [id, lang] = ref.split("~"); renderTalk(id, at ? +at : null, lang || null); }
    else if (page === "book") { const [pg, qid] = (rest[1] || "").split("@"); renderBook(rest[0], pg ? +pg : null, qid ? +qid : null); }
    else if (page === "group") window.CQGroup.render(main, rest[0] || "", { state, saveState, agePicker, topicPicker, langPicker, countFor, poolFor });
    else if (page === "print") window.CQPrint.render(main, { state, saveState, agePicker, topicPicker, langPicker, poolFor, AGES, AGE_NAMES });
    else if (page === "about") renderAbout();
    else if (page === "feedback") renderFeedback();
    else renderPlay();
    if (page !== "talk") window.scrollTo({ top: 0 });
  }

  // One count per device per day for opening Little Lotus (the date is kept only on the device).
  try { const today = new Date().toISOString().slice(0, 10); if (store.get("countedDay", "") !== today) { store.set("countedDay", today); count(window.Android ? "open_app" : "open_web"); } } catch (err) {}

  window.CQ = { D, BK, srcText, promptFor, shownText, bookHref, talkCountry, mapSVG, withYears, el, vtt, count, shuffle, sample, talk, ytLink, ytShort, fmtTime, niceDate, optionsFor, pickRound, blankedNode, sourceBlock, speak, canSpeak, lotusSVG,
    store, CHAKRA_COLOR, TILE_COLORS, TYPE_PROMPT, AGES, AGE_NAMES, OPTION_COUNT };
  // "Get app" downloads the Android app, so it only belongs on the website, not inside the app.
  if (window.Android) document.querySelectorAll(".nav-app").forEach(a => a.remove());
  applyTheme();
  applyAge();
  setTimeout(() => document.documentElement.classList.add("ready"), 300); // colour changes animate only after the first paint
  window.addEventListener("hashchange", route);
  window.addEventListener("DOMContentLoaded", route);
  if (document.readyState !== "loading") setTimeout(route, 0);

  // Let the splash bloom for a moment, then fade it once the first screen is ready.
  const splash = document.getElementById("splash");
  if (splash) {
    const hide = () => { splash.classList.add("done"); setTimeout(() => splash.remove(), 600); };
    const reduced = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(hide, Math.max(reduced ? 300 : 2200 - performance.now(), 0));
    splash.addEventListener("click", hide);
  }

  // Offline copy. A new version downloads in the background; when it takes over an open page,
  // offer a reload, since the page itself is still the old version until then.
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js").then(reg => {
      // Check again whenever the app comes back to the screen, so a long-open tab finds updates too.
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => {}); });
    }).catch(() => {});
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || document.getElementById("update-bar")) return; // first install: nothing to reload
      document.body.append(el("div", { class: "update-bar", id: "update-bar", role: "status" },
        el("span", {}, "Little Lotus has been updated."),
        el("button", { class: "btn accent small", onclick: () => location.reload() }, "Reload"),
        el("button", { class: "btn ghost small", "aria-label": "Later", onclick: e => e.currentTarget.parentNode.remove() }, "Later")));
    });
  }
})();
