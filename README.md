# Virtual Event Platform

A self-controlled virtual event / virtual exhibition platform:
3D-rendered venue with editable touch points and screens, booths with leads and chat, a **built-in live stage (no Zoom link)** with raise-hand → give-mic, live captions + translation, seat map, attention pings, and a Super Admin dashboard that controls everything.

**Many events at once:** one platform runs any number of events side by side (each with its own venue, booths, agenda, guest list, team and reports, and its own entry link `/e/<event>`). Super admins manage them all from **Admin → All events** with live “online now” counts.

**Email-only entry:** guests type their email; only emails on that event’s guest list get in (no sign-up, no password). Team accounts confirm a 6-digit email code.

**AI:** “Ask AI” concierge for attendees (finds booths, products, live sessions, takes you there – English/Hindi/Hinglish), booth picks and people matchmaking, question grouping + summary for speakers, “Write with AI” for booths, and an **AI studio** that creates a matching set of images for every screen, booth banner and the entry page in one theme and puts them in place.

**Exhibition hall:** booths are placed automatically in a front and back row (up to 6 each, e.g. 5+5, 6+4, 4+6) with brand colours, names, screens, touch areas and a stage spotlight on hover. More booths open in further hall views.

**Networking & engagement:** agenda / my agenda, speakers, attendee directory with AI matchmaking, business-card exchange, 1:1 chat, lounge networking tables, exhibitor finder, meeting booking with exhibitors, briefcase, quizzes, feedback forms, e-poster gallery with voting, leaderboard, FAQ.

The demo venue is rendered in Blender (Cycles); `docs/blender/` has the script, so the scenes, screen positions and touch points can be regenerated.

Requirements, competitor research and architecture: [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md).

---

## Quick start (demo mode – no server needed)

```bash
npm install
npm run dev      # open http://localhost:5173
```

With no `.env`, the app runs in **demo mode**: data stays in your browser.
Enter with a demo email (listed on the entry page, e.g. `priya@demo.com` or `guest@demo.com`). Team emails such as `admin@demo.com` show their 6-digit code on screen in the demo. Open Exhibition Zone → Banarasi Handloom → View products → Enquire. Choose a product, submit the form and check the enquiry in the exhibitor account. The six AI-generated photos in `public/demo/craft` and all prices illustrate a sample catalogue.

[Entrance preview](docs/preview/entrance.jpg) · [Mobile booth preview](docs/preview/mobile-booth.jpg)

Use the demo emails and **open several tabs** (e.g. Super Admin, Dr. Rahul (speaker), Priya, Amit) to test:

- Admin → *Live overview*: see people move between zones in real time, ping someone, send an announcement / move everyone to the keynote.
- Admin → *Sessions* → **Go live**, then attendees open the Auditorium → *Join live session*.
- Attendee: **Raise hand** → speaker tab: **Allow** → attendee: **Speak now** / hold **Space** → everyone sees “Priya is speaking”.
- Speaker: **Live captions** (Chrome) or type a caption line → attendees pick Hindi etc. → translated subtitles (+ AI voice).
- Admin → *Event settings* → attention checks: set idle to `0.2` minutes to see the “Are you still listening?” pings quickly.
- Admin → *Scenes* → open a scene → add touch points / screens, drag them, change what a screen shows, Save → visitors update instantly.
- Admin → *Booths* → **Exhibition hall layout**: change front/back row counts and booth order; the hall updates live.
- Admin → *All events* → **New event**: copy the venue of an event or start from the template, then *Manage* it or open its entry link.
- Admin → *AI studio*: pick a theme and the screens/booths, and create a matching image set (demo uses a free public image service, ~15 s per image).

Real audio/video needs LiveKit (below). Everything else works in demo mode.

---

## Production setup

### 1. Supabase (database, auth, realtime, storage)
1. Create a project at supabase.com.
2. Run both SQL files in `supabase/migrations/` in order (SQL editor, or `supabase db push`). This creates the first event (`main`).
3. Deploy the entry function and name the platform admins (they manage every event):
   ```bash
   supabase functions deploy event-login --no-verify-jwt
   supabase secrets set PLATFORM_ADMIN_EMAILS=you@company.com,ops@company.com
   ```
4. Auth → Email templates → *Magic Link*: include `{{ .Token }}` so team members receive a 6-digit code. Auth → URL configuration: add your site URL.
5. Sign in with a platform admin email (code by email), then add guests in *Users & access* (one by one or CSV `name,email,role,booth`).

### 2. LiveKit (live audio/video – replaces Zoom)
1. Create a project on LiveKit Cloud (or self-host the open-source LiveKit server).
2. Deploy the edge functions and set secrets:
   ```bash
   supabase functions deploy livekit
   supabase functions deploy translate
   supabase secrets set LIVEKIT_API_KEY=... LIVEKIT_API_SECRET=... LIVEKIT_HTTP_URL=https://<project>.livekit.cloud
   supabase secrets set GOOGLE_TRANSLATE_API_KEY=...   # optional – fallback translation for mobile/Safari/Firefox
   ```

### 2b. AI (optional)
```bash
supabase functions deploy ai
supabase secrets set AI_API_KEY=...            # any OpenAI-compatible provider
# optional: AI_BASE_URL=https://api.openai.com/v1  AI_CHAT_MODEL=gpt-4o-mini  AI_IMAGE_MODEL=gpt-image-1
```
Without a key the concierge answers from the event's own data and images use the free public generator.

### 3. Frontend
```bash
cp .env.example .env
# VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_LIVEKIT_URL=wss://<project>.livekit.cloud
npm run build    # deploy dist/ to Vercel, Netlify or any static host (SPA rewrite to index.html)
```

---

## Using your Blender renders
- Render each zone at **16:9** (e.g. 3840×2160) as an image or a short seamless loop video.
- Leave LED walls, standees and booth panels **plain** in the render. In *Scenes*, add a **Screen**, drag its 4 corners onto that panel – any image/video is perspective-fitted onto it. Change it any time without re-rendering.
- Walk-through / tunnel renders → *Scene settings → Entry transition video*. Opening fly-through → *Event settings → Intro video*.
- Exhibition hall: `docs/blender/hall2.py` renders the empty hall plus one booth per row/position (with a tint mask), so the web app can place any number of booths in brand colours. Change the booth model or camera there and re-render.
- Touch points: label button, pulse dot, or invisible **clickable area** (good for whole booths). Actions: go to scene, open booth, open image/video/PDF, join live session, resource library, chat, link, leaderboard.

## Roles
| Role | Can do |
|---|---|
| Platform admin | Every event: create, copy, archive and switch events (All events) |
| Super Admin | Everything in their event: scenes, media, booths, hall layout, AI studio, settings, guest list (roles/block), sessions, reports |
| Moderator | Live overview, sessions & live control (give mic, ping, remove), approve/block, Q&A/polls, help desk, reports |
| Speaker | Go live, speak, camera/screen share, captions, give mic to raised hands, Q&A/polls |
| Exhibitor | Edit own booth, see own leads, answer booth chats |
| Attendee | Explore venue, booths, enquire, chat, join sessions, raise hand, Q&A, polls, certificate |

## Project structure
```
src/lib/backend/      demo (local) + Supabase adapters behind one interface
src/lib/attention.ts  "are you listening?" ping logic
src/lib/perspective.ts  4-corner screen mapping (CSS matrix3d)
src/components/SceneCanvas.tsx  scene renderer + visual editor
src/pages/attendee/   venue, booths, leaderboard, certificate, presence/commands runtime
src/stage/            live stage (LiveKit), hand queue, Q&A, polls
src/pages/admin/      dashboard pages
src/lib/hall.ts       automatic booth rows for the exhibition hall
src/lib/ai.ts         concierge, recommendations, question grouping, image prompts
src/lib/eventScope.ts which event a tab is in (/e/<event>)
supabase/             SQL migrations (RLS per event) + edge functions (event-login, ai, livekit, translate)
```

## Notes & limits
- Browser speech recognition (captions) works in Chrome/Edge desktop. On-device translation works in Chrome desktop 138+; other browsers use the `translate` edge function.
- Recording, breakout rooms and server-side speech-to-text are listed as next steps in `docs/REQUIREMENTS.md`.
- Attendance tracking is explained on the entry page (privacy notice). Review the wording with the client's legal team.
- Email-only entry means anyone who knows a guest's email could enter as them. For high-security events, turn the guest role into a team role (code by email) or keep the link private.
