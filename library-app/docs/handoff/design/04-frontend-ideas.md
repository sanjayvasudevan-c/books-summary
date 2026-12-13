# Library Navigator: frontend ideas for the redesign

Brainstorm written 13 Dec 2026 from React Bits, Aceternity UI, Magic UI, Motion Primitives, three.js / drei, React Three Fiber, GSAP, 21st.dev and Awwwards, mapped onto the app's real screens. These are ideas for the coming redesign; the owner rule still stands that today's look stays unchanged until that design is chosen.

## 1. The constraint that shapes everything

The app is **Expo / React Native** with NativeWind (Tailwind classes), Reanimated 4, react-native-svg, and a **three.js map running inside a WebView** (three r128 from a CDN). It ships to Android, iOS and the web.

- **React Bits, Aceternity UI, Magic UI, Motion Primitives and most of 21st.dev are web components** (DOM + Tailwind + Motion/Framer Motion). They drop straight into the **web build and the admin screens on the web**, but on a phone they have to be **rebuilt in React Native** with Reanimated (or Moti), react-native-svg and, for shaders, React Native Skia. Treat them as a visual reference library, and port the 10 to 15 you pick.
- **GSAP is now free for commercial use, all plugins included** (Webflow, April 2025). It runs in the browser, so it fits the **web build and inside the 3D map's WebView**, not in native screens.
- **three.js / drei / React Three Fiber:** the cheapest big win is to keep the map in its WebView and upgrade it there (modern three, drei-style helpers, GSAP camera moves). R3F has a `/native` entry for Expo (`expo-gl`), but people describe it as painful beyond static models, so don't move the map to native R3F until there's a reason.
- **Budgets from the design:** small bundle, lazy screens, no heavy libraries on the student path, reads stay at 6 per open. Every animation needs a `prefers-reduced-motion` / "reduce motion" fallback, and nothing should drain battery on low-end Android phones.

## 2. Three visual directions to choose from

| Direction | Feel | Borrow from | Fits |
|---|---|---|---|
| **A. Paper and ink** | Cream paper texture, deep black type, books as physical objects that lift and settle | Awwwards: Obys "Design Books" (stacked pages, GSAP lift-and-settle, paper grain, heavy smooth scroll) | Calm, bookish, quiet; ages well; easy on performance |
| **B. Night library** | Dark navy (the app already uses `#0f172a`), warm lamp glows on shelves, soft particles like dust in light | Aceternity Lamp, Spotlight, Sparkles; Magic UI Light Rays, Particles; React Bits backgrounds | Reels, map at night, exam season mood; matches the current splash colour |
| **C. Campus modern** | Bright bento grids, bold numbers, playful micro-interactions | Magic UI Bento Grid, Number Ticker, Marquee; Motion Primitives Animated Number, Dock | Dashboard, Explore, club hub; most "app store" looking |

My suggestion: **A for reading surfaces (title info, search, roadmaps), B for the map and reels, with C's bento only on the dashboard.** One palette and type scale across all three keeps it coherent.

## 3. Screen-by-screen ideas

### Sign in (AuthScreen)
- A slow, low-cost background: React Bits **Topography** or Aceternity **Background Lines** as a still SVG with a gentle drift (Reanimated on native).
- Text effect on the welcome line: Motion Primitives **Text Effect** or Magic UI **Blur Fade** (one word at a time, once).
- Aceternity **Placeholders and Vanish Input** for the email box ("you@college.edu" cycling examples), simplified for native.

### Home and Explore
- Magic UI **Bento Grid** for Explore's rows (Reels, Roadmaps, Clubs, Tech Weekly, My requests, Ask the librarian), each tile with a tiny live hint (new reels count, next due date).
- Magic UI **Marquee** of book covers or "Back on shelf today" titles, paused for reduced motion.
- Aceternity **Floating Dock** / Motion Primitives **Dock** as inspiration for the bottom nav: the active tab grows slightly, others shrink.
- A "daily concept card" (already in the design) as an Aceternity **Card Stack**: swipe the top card away to see tomorrow's teaser.

### Search
- Motion Primitives **Morphing Dialog**: tapping the search bar morphs it into the full search sheet (shared-element feel). On native, Reanimated layout transitions do this.
- Results appear with Magic UI **Animated List** (staggered fade in), capped at the first 10 rows so it stays fast.
- Exact matches (accession number, ISBN, call number) get a Magic UI **Shine Border** for a second.
- Empty state: Aceternity **Text Generate Effect**: "No book here yet. Want to request it?" linking to book requests.

### Title info (book page)
- Cover with Aceternity **3D Card** / Motion Primitives **Tilt** (gyroscope tilt on phones via `expo-sensors`), very subtle.
- Chapters as Motion Primitives **Accordion** with **Disclosure**; chapter notes slide open.
- "Where is it?" button that opens the map with a GSAP camera fly-to the shelf (see map ideas).
- Difficulty and topics as chips; Magic UI **Highlighter** underlines the topic the student searched for.
- Availability count with Motion Primitives **Sliding Number** when it changes.

### 3D library map (WebView, biggest wow for least risk)
- Upgrade three r128 to a current three version inside the WebView and add drei-style pieces by hand: soft contact shadows, environment light, outlines on hover.
- **GSAP camera fly-throughs** when you tap "Show on map": the camera eases from the overview to the exact bay and row, the shelf glows (Aceternity **Spotlight** idea, done as a three.js spotlight).
- "Night mode" map: dark room, warm point lights over each section, dust particles (React Bits **Particles** idea in three.js Points).
- Isometric labels that stay readable: HTML overlay labels like drei `<Html>`, fading by distance.
- Shelf elevation view: books as spines you can scrub through (Awwwards "library spines" inspiration), coloured by department.

### Borrow, QR scan and returns
- Scan success: Magic UI **Confetti** for the first borrow of the week only (healthy-use rule: not every time).
- Borrow bill overlay as a paper receipt that prints down (direction A), with a Motion Primitives **Steps** indicator for request, approved, collected.
- Due-date ring with Magic UI **Animated Circular Progress Bar**.

### Reels
- Full-screen vertical cards with a React Bits background per card type (Aurora, Light Rays, Strands), rendered with React Native Skia shaders on native.
- Hook text with React Bits **Split Text** / Motion Primitives **Text Shimmer** (one pass, then still).
- End card (session of 10) with Aceternity **Wobble Card** and a calm "That's today's 10" message, no infinite feed.
- Ambient sound toggle with Magic UI **Ripple** around the speaker icon while playing.

### Roadmaps
- Aceternity **Timeline** / **Tracing Beam**: a line that fills as stages are completed; each stage shows its suggested real books.
- Magic UI **Animated Beam** linking a stage to the shelf it lives on (the "how the dots connect" idea made visible).
- Gaps (Git, Kubernetes, React...) shown with a dashed border and a "Request this book" button.

### Club hub and Tech Weekly
- Tech Weekly as an issue you flip like a newsletter (direction A), with Aceternity **Sticky Scroll Reveal** on the web build.
- Club cards with Magic UI **Magic Card** (spotlight follows the finger on web, a soft glow on native).
- Podcast episodes as a Motion Primitives **Infinite Slider** of covers.

### Dashboard
- Magic UI **Number Ticker** for books read, XP and streak; Motion Primitives **Animated Number** on level-up.
- Badges in a Magic UI **Bento Grid**; earned ones flip with React Bits / Magic UI **Text 3D Flip** style card flips.
- Weekly recap as a short story sequence (like reels, 4 cards), not a long page.
- Leaderboard (opt-in only) with Magic UI **Avatar Circles**.

### AI librarian (LibrarianModal)
- Motion Primitives **Chat Container**, **Text Loop** for "searching the shelves...", and **Tool Call Display** to show which books it looked at.
- Answers cite books as tappable chips that open the title page; the "general explanation" box styled differently (dashed border) so students see it isn't from a library book.

### Admin and content screens (web first)
- These are mostly used on a laptop, so the web components can be used as they are: Aceternity **File Upload** for bulk import, **Multi Step Loader** for imports, Magic UI **File Tree** for packs and versions, Motion Primitives **Toolbar Expandable** for editor actions.
- Guided reshelve: GSAP-driven path on the map from the desk to the shelf, one step at a time.

## 4. How to bring each source into Expo (and Expo Go)

Checked against the native modules Expo Go ships for SDK 58 (`expo/bundledNativeModules.json`). "Expo Go" means it runs in the Expo Go app with no custom build.

| Source | Web build and admin | Phone screens | Runs in Expo Go? |
|---|---|---|---|
| React Bits | Copy with the shadcn CLI (`@react-bits/<Name>-TS-TW`) | Rebuild with Reanimated; shader backgrounds with React Native Skia | Not as is (web DOM). Rebuilt with Reanimated or Skia: yes |
| Aceternity UI | Copy-paste (Tailwind + Motion) | Rebuild; most effects are transforms and gradients | Not as is. Rebuilt with Reanimated, expo-linear-gradient, expo-blur: yes |
| Magic UI | shadcn registry | Rebuild; Number Ticker, Marquee, Animated List are small ports | Not as is. Rebuilt: yes |
| Motion Primitives | Copy-paste (Motion + Tailwind) | Reanimated layout animations cover Morphing Dialog, Accordion, Sliding Number | Not as is (Motion for web). Rebuilt with Reanimated or Moti: yes |
| 21st.dev | Copy community components | Same as above | Same as above |
| GSAP | Yes (free, all plugins) | Only inside a WebView (the 3D map, a Tech Weekly page) | Yes inside the WebView (react-native-webview is in Expo Go); not in native screens |
| three.js / drei | Inside the map WebView | Same WebView | Yes (the map already runs this way) |
| React Three Fiber | Web build could render the map directly | `@react-three/fiber/native` + `expo-gl` | Yes: expo-gl is in Expo Go and R3F/drei are plain JavaScript; keep scenes simple |
| Awwwards | Inspiration | Inspiration | n/a |

**Expo Go-safe building blocks** (all ship inside Expo Go for SDK 58, so adding them needs only `npx expo install <name>`, no custom build):

| Need | Use | In Expo Go |
|---|---|---|
| Animations, layout transitions, gestures-driven motion | react-native-reanimated (already in the app), Moti (plain JS on top of Reanimated) | Yes |
| Gestures (swipe cards, drag) | react-native-gesture-handler | Yes (not in the app yet) |
| Shaders, glows, particles, blur, gradient text | @shopify/react-native-skia | Yes (2.14 in Expo Go) |
| Gradients and frosted glass | expo-linear-gradient, expo-blur | Yes |
| Vector animations (badges, confetti) | lottie-react-native | Yes |
| Tactile feedback on scan success | expo-haptics | Yes |
| 3D | expo-gl + @react-three/fiber/native, or the existing three.js WebView | Yes |
| Tilt from the phone's motion | expo-sensors (already in the app) | Yes |

Avoid for Expo Go: anything that says "requires a development build" or ships its own native code outside Expo Go's list (for example react-native-mmkv, react-native-vision-camera, @react-native-firebase).

## 5. A sensible first batch (10 picks)

| # | Idea | Screen | Effort | Expo Go way |
|---|---|---|---|---|
| 1 | GSAP camera fly-to-shelf + shelf glow | Map, "Show on map" | M | GSAP inside the map WebView |
| 2 | Morphing search bar into search sheet | Search | S | Reanimated layout transition |
| 3 | Animated List results + Shine Border on exact match | Search | S | Reanimated entering animations + Skia or gradient border |
| 4 | Bento Explore grid with live hints | Explore | M | Plain views + Reanimated |
| 5 | Timeline / tracing beam roadmap | Roadmaps | M | react-native-svg path + Reanimated |
| 6 | Number Ticker stats + flipping badges | Dashboard | S | Reanimated (or Moti) + Lottie for badges |
| 7 | Paper texture + lift-and-settle title page | Title info | M | Image texture + Reanimated springs |
| 8 | Skia background per reel card type | Reels | M | @shopify/react-native-skia |
| 9 | Due-date ring + receipt-style borrow bill | Borrow | S | react-native-svg + Reanimated |
| 10 | Night mode map with warm lights and dust | Map | M | three.js inside the map WebView |

All 10 run in Expo Go. S is about half a day for a coding agent, M one to two days, each including a reduced-motion fallback and a test.

## 6. Rules to keep it fast and kind

- One moving thing per screen at a time; nothing loops forever except an explicit ambient background, and that pauses off-screen.
- Respect reduce motion on every effect; the app must be fully usable with all of it off.
- Keep the student entry bundle growth under about 50 KB; lazy-load heavy screens (reels, map upgrades, admin) as the app already does.
- Test on a low-end Android phone before keeping any shader or particle effect.
- Contrast and text size checked for every theme (dark night-library mode especially).

## Sources

- [React Bits README](https://raw.githubusercontent.com/DavidHDev/react-bits/main/README.md)
- [Aceternity UI component list](https://ui.aceternity.com/llms.txt)
- [Magic UI component list](https://magicui.design/llms.txt)
- [Motion Primitives on 21st.dev](https://21st.dev/@ibelick/library/motion-primitives.md)
- [21st.dev](https://21st.dev/?tab=home)
- [GSAP becomes 100% free (Webflow)](https://webflow.com/blog/gsap-becomes-free)
- [React Three Fiber installation](https://r3f.docs.pmnd.rs/getting-started/installation)
- [The current state of R3F in React Native Expo](https://trifonstatkov.medium.com/the-current-state-of-using-react-three-fiber-in-react-native-expo-c65918593eaf)
- [Obys' Design Books on Codrops](https://tympanus.net/codrops/2026/01/12/obys-design-books-turning-a-reading-list-into-a-tactile-web-library/)
- [Awwwards: Books of Design](https://www.awwwards.com/sites/books-of-design)
- [Awwwards: Mendo book store](https://awwwards.com/sites/mendo-book-store)
- [Awwwards: library spines inspiration](https://www.awwwards.com/inspiration/library-spines-collins-1)
