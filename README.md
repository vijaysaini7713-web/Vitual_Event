# Virtual Event Platform

A self-controlled virtual event / virtual exhibition platform:
3D-rendered venue with editable touch points and screens, booths with leads and chat, a **built-in live stage (no Zoom link)** with raise-hand → give-mic, live captions + translation, seat map, attention pings, and a Super Admin dashboard that controls everything.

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
Select **Enter as attendee** for a short demo. Open Exhibition Zone → Banarasi Handloom → View products → Enquire. Choose a product, submit the form and check the enquiry in the exhibitor account. The six AI-generated photos in `public/demo/craft` and all prices illustrate a sample catalogue.

[Entrance preview](docs/preview/entrance.jpg) · [Mobile booth preview](docs/preview/mobile-booth.jpg)

Use **Explore other roles** and **open several tabs** (e.g. Super Admin, Dr. Rahul (speaker), Priya, Amit) to test:

- Admin → *Live overview*: see people move between zones in real time, ping someone, send an announcement / move everyone to the keynote.
- Admin → *Sessions* → **Go live**, then attendees open the Auditorium → *Join live session*.
- Attendee: **Raise hand** → speaker tab: **Allow** → attendee: **Speak now** / hold **Space** → everyone sees “Priya is speaking”.
- Speaker: **Live captions** (Chrome) or type a caption line → attendees pick Hindi etc. → translated subtitles (+ AI voice).
- Admin → *Event settings* → attention checks: set idle to `0.2` minutes to see the “Are you still listening?” pings quickly.
- Admin → *Scenes* → open a scene → add touch points / screens, drag them, change what a screen shows, Save → visitors update instantly.

Real audio/video needs LiveKit (below). Everything else works in demo mode.

---

## Production setup

### 1. Supabase (database, auth, realtime, storage)
1. Create a project at supabase.com.
2. Run both SQL files in `supabase/migrations/` in order (SQL editor, or `supabase db push`).
3. **The first account that registers becomes Super Admin.** Everyone after that follows *Event settings → Registration* (approval required by default; invited emails are approved automatically).
4. Auth → URL configuration: add your site URL. Optionally turn off “Confirm email” for faster event registration.

### 2. LiveKit (live audio/video – replaces Zoom)
1. Create a project on LiveKit Cloud (or self-host the open-source LiveKit server).
2. Deploy the edge functions and set secrets:
   ```bash
   supabase functions deploy livekit
   supabase functions deploy translate
   supabase secrets set LIVEKIT_API_KEY=... LIVEKIT_API_SECRET=... LIVEKIT_HTTP_URL=https://<project>.livekit.cloud
   supabase secrets set GOOGLE_TRANSLATE_API_KEY=...   # optional – fallback translation for mobile/Safari/Firefox
   ```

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
- Touch points: label button, pulse dot, or invisible **clickable area** (good for whole booths). Actions: go to scene, open booth, open image/video/PDF, join live session, resource library, chat, link, leaderboard.

## Roles
| Role | Can do |
|---|---|
| Super Admin | Everything: scenes, media, booths, settings, users (roles/approve/block), sessions, reports |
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
supabase/             SQL migration (RLS) + edge functions (livekit, translate)
```

## Notes & limits
- Browser speech recognition (captions) works in Chrome/Edge desktop. On-device translation works in Chrome desktop 138+; other browsers use the `translate` edge function.
- Recording, AI matchmaking, breakout rooms and server-side speech-to-text are listed as next steps in `docs/REQUIREMENTS.md`.
- Attendance tracking is shown to users at registration (privacy notice + consent checkbox). Review the wording with the client's legal team.
