# Little Lotus

Quizzes, talks and printable worksheets from Shri Mataji Nirmala Devi's own words, for every age from 1 to 26+.

## Download for Android

1. On your Android phone (Android 7 or newer), open the [latest release](https://github.com/sahajisy/little-lotus/releases/latest) and tap **LittleLotus.apk**.
2. Open the downloaded file. If Android asks, allow your browser to install apps.
3. Tap **Install**.

The app works fully offline, with no ads, no accounts and no data collected ([privacy policy](https://sahajbalgunde.com/little-lotus-privacy/)). A Google Play version is coming soon.

## What is in the app

- **Play:** choose an age group (1–6, 7–13, 14–18, 19–25, 26+) and a topic: any puja, event or chakra.
  - *Which word did Shri Mataji say?* Fill in the missing word.
  - *Put her words back in order.*
  - *At which puja did she say this?* (ages 14 and up)
  - *In which decade did she say this?* (adults)
  - Little ones get two big choices, short sentences and read-aloud.
- **Play together:** one quiz for a whole room. Everyone answers on their own phone by scanning a code, or teams answer with printed A, B, C, D cards on one screen, or both. In the Android app the room runs on the phone over the local Wi-Fi or its hotspot, so nothing leaves the room. On the website the room runs online (`app/room.php`), so players can join from anywhere; their names and answers are kept only while the room is open, at most 4 hours.
- **Books:** quizzes and a page-by-page reader from Sahaja Yoga books, built by `tools/build_books.py` from the PDF (first: *Nirmal Fragrance*, compiled by Rabi Ghosh, used with permission). Same rule as the talks: one sentence exactly as printed, with its page. Book rounds add hands-on questions: build the word from its letters, spot the changed word, match lines with their words, and which part of the book a line is from. Map questions (tap the country on a world map) and year questions (slide to the year) are also mixed into talk rounds, from the place in the talk's title and its date (a sentence that names its own place isn't asked). In books they come from the quotes the book dates and places, and its list of Shri Mataji's awards. The world outline is Natural Earth (public domain), made into `app/world.js` by `tools/make_world_map.js`.
- **Usage counts:** the website and the app add 1 to anonymous daily totals (opened, quizzes finished, talks opened, prints, games, players, feedback) through `app/stats.php`. No cookies, IDs or addresses are stored. The totals are shown on `stats.html`, which needs the stats password; only its SHA-256 fingerprint is in the repository.
- **Talks:** more than 2,200 talks, grouped by puja, event, chakra and language, and searchable.
- **Print:** worksheets for any topic and age: colour the chakras, trace her words, multiple choice with QR codes, matching, word search, crossword, fill in the blanks, reflect and write, with an answer key.
- **Languages:** English, हिंदी (Hindi) and मराठी (Marathi).

Her words are never changed, and no AI wrote any of the text.

## Use it on a computer

Open `app/index.html` in Firefox or Brave. Everything works offline, including printing. The `app/` folder is also a complete static website that can be installed as a web app (PWA).

## Developer

Little Lotus was developed by **Sahaj Balgunde**.

- Website: <https://sahajbalgunde.com/>
- GitHub: <https://github.com/sahajisy>
- LinkedIn: <https://in.linkedin.com/in/sahaj-balgunde>
