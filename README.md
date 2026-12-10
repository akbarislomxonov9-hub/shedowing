# Shedowing

salom qara men inglis tilida va uzbek va rus tillari va arab va kores tillarida hadowing site yaratmoqchiman u saytda 4 ta bolim boladi huddi instagramdagi dek boladi  va mana shu larni hammasi ishlaydi masalan men reelsdan uzimga yoqqan videoni lyrs bilan tagiga lyrs va tepasiga video shafof glass stilda turadi va video davom etaveradi va tagiga lyrs yzoilib ketadi va efektlarni korsatadi va daraja tanlanadi  c1 c2 c3 b1 b2 b3 a1 a2 a3 va  beginner boladi va bvreels ga like bosilsa va videoni tagioga use this reel turadi va qidiruvda reels lar boladi va create da video link bilan yuklanasa va file qilib yuklansa buladi va lyrs avtomatik qoyiladi va aniq va gapirilayotgan shadowing video ni tagiga animatsiya bolib lyrs chiqadi va 1 minutlli 5 minutli va 20 .

home bolimida shafof dizaynda boladi va videoni lyrs audioga qarab aytilgan gaplar gizil boladi va profilda dark loight mode va kop funksional sozlamalar boladi

saytdagi til almashuvi ham uz dizayniga hoa boladi va shafof shisha dizaynida boladi va yumshoq animatsiyali buttonlar ham boladi menga toliq shu saytni puxta qilib ber

## Locked
- Visual direction "Dark glass" (user approved the drawn screens: "ha zor"): near-black background with soft colourful blurred gradient blooms, frosted transparent glass panels, red as the single accent (spoken lyric words, active states, progress), clean modern sans. Light mode also required ("profilda dark loight mode").
- Navigation: Instagram-style left sidebar (from the attached screenshot, Messages removed): Home, Reels, Search, Notifications (red dot), Create, Profile. App name on screens: "Shadow".
- Designed screens, desktop (1280×832), app opens on Home: Home, Reels, Create, Profile & Settings. Follow the attached screen pictures and design.md for layout and copy.
- Home: language chips EN · UZ · RU · AR · KO, level chips Beginner, A1, A2, A3, B1, B2, B3, C1, C2, C3, duration chips 1 min · 5 min · 20 min; glass card with video on top and scrolling lyrics below; words already spoken turn red in sync with the audio ("aytilgan gaplar gizil boladi"), animated karaoke-style; like, "Use this reel", speed, repeat line; streak and daily progress rail.
- Reels: vertical video, glass lyrics panel over the lower part with the current word red, like/comment/share/save, level badge, duration, "Use this reel".
- Search: finds reels (filter by language, level, duration).
- Create: upload by video link or by file; lyrics are generated automatically from the audio with accurate word timings; choose language, level, length; publish.
- Profile: stats, My reels / Liked / Saved, settings panel with Dark/Light theme toggle and many settings (interface language, highlight colour, lyrics size, default speed, show translation, daily goal, notifications).
- Interface language switcher has its own custom design in the glass style ("til almashuvi ham uz dizayniga hoa boladi va shafof shisha dizaynida"). Interface in English, Uzbek, Russian, Arabic (RTL), Korean.
- Buttons have soft, smooth animations ("yumshoq animatsiyali buttonlar").

## Open
- Architecture, accounts and backend (Lovable Cloud for users, likes, uploads, storage), transcription with word-level timestamps via Lovable AI, how link uploads are fetched, seed content, Search and Notifications screen layouts (worked out from the designed screens), mobile layouts, empty/loading/error states, accessibility.

Build a real working app, not a clickable prototype; the screen files show layout, content and look and are never code to copy. The screens are the moments the user designed, not the whole product. Before building, walk through each flow as its user would and design what the pictures leave out, as a product designer would for this product: the steps a flow needs to finish and how the app responds to what the user does, including the moments its users will actually run into, like waiting on something or finding nothing yet. Add nothing a user of this product would never meet. Never leave a step the product's core flows need as "coming soon". Where such a step needs an outside service, build every part up to it and say in your reply what's left to connect. Fill product gaps only, never a look the design set: an added step reuses the design's tokens, chrome and parts and the nearest designed screen's layout. Look at every screen's picture before writing code; design.md says which picture holds each screen. Use each finished screen's copy exactly as design.md lists it. The screens' photos are placeholders for the mockups only: replace every photo design.md lists as design.md says, and ship no set photo or its URL. Build and check each screen at desktop 1280×832. After building, screenshot the app at that size, compare each finished screen with its picture, and fix every visual difference you didn't choose. End your reply with "Changed from the mockups": each deliberate change and why, and "Added beyond the mockups": each step, state or interaction you built that no screen shows.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://shedowing.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/7a857c4e-ad9a-4126-af4e-c7df1ce5bcf3).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
