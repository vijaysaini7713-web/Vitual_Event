# Virtual Event Platform – Requirements, Research & Architecture

## 1. Why we are building this
The current platform (Craft Collective style 3D venue) works well visually, but:
- every banner/video/touch-point change needs a developer or a 3D re-render,
- live sessions depend on an external Zoom / YouTube link,
- there is no way to see who is really attending, where they are, or whether they are still listening.

Goal: **one platform the organiser controls end-to-end from a Super Admin dashboard**, with a built-in live stage.

## 2. Requirements (from the brief) → where they live
| # | Requirement | Implementation |
|---|---|---|
| 1 | Backend/dashboard to change images & videos | Admin → **Media library** (upload, replace file everywhere it is used) + **Scenes** (background, screens) |
| 2 | Add / remove / move touch points | Admin → **Scenes → editor**: drag-and-drop pill / pulse / clickable-area touch points, choose the action |
| 3 | Change content on screens in the render without re-rendering | **Screen slots**: drag 4 corners onto a screen in the render; any image/video is perspective-mapped onto it |
| 4 | Replace Zoom with own live streaming | **Live stage** on LiveKit (WebRTC, open-source, self-host or cloud). Embed URL kept as fallback |
| 5 | Speaker “Speak now” button / keyboard key | Speak toggle + **hold SPACE push-to-talk** |
| 6 | Audience button to ask by voice, speaker sees highlighted name, hears them | **Raise hand** → hand queue (oldest first, name + company + seat) → **Allow** gives that person the mic → red “Priya (Fab Retail) is speaking” banner for everyone |
| 7 | Live translation (speaker English → listener Hindi) | Live captions from speaker’s voice → each listener picks a language → translated subtitles + optional **AI voice in that language** |
| 8 | Super admin allows / blocks users | **Users & access**: approve, block (kicks out instantly), change role, assign booth, pre-approve by email/CSV |
| 9 | Super admin changes images/videos/PDFs | Media library, Booth editor, Scene editor |
| 10 | Track where each user went | **Journey** timeline per user (zones, time per zone, booths, downloads, sessions, pings) |
| 11 | See where everybody is right now | **Live overview** venue map: people per zone, active/idle/away, device |
| 12 | Seat map with names during a conference | BookMyShow-style **seat map**: green active, yellow pinged, grey away, ✋ hand, 🎤 speaking |
| 13 | Inactive → “Are you listening?” ping, logout after 3–4 pings | **Attention checks**: random idle threshold → ping 1…N (sound + browser notification if tab hidden) → Away (default) or auto-logout (strict mode). Admin can ping one person / everyone |
| 14 | Exhibition hall: overview of all booths, then a single branded booth | Hall overview → click → 3D single-booth view with branding and touch points (glass buttons, animations) |
| 15 | Spotlight from the top centre on the hovered booth, glass glow | Beam from the top centre, small light pool at the booth’s base, rest of the hall dimmed, glowing glass frame + name chip in the booth colour |
| 16 | Booth count changes; set front/back rows (5+5, 6+5, 4+6 …) from super admin | **Booths → Exhibition hall layout**: automatic or manual rows (up to 6 each), booth order, live preview; touch areas follow automatically; extra booths open in further hall views |
| 17 | Attendee login with email; only emails on the attendee list; no sign-in/register | Email-only entry against the event’s **guest list** (Users & access → Add guest / CSV). Team roles confirm a 6-digit email code. Registration removed |
| 18 | AI features | “Ask AI” concierge, booth picks + people matchmaking, Q&A grouping + summary for speakers, “Write with AI” for booths |
| 19 | Generate images in the same theme for lobby / auditorium etc. and upload automatically | **AI studio**: one theme → images for every chosen screen, booth banner and the entry page; saved to the media library and placed automatically |
| 20 | Super admin runs 8–10 events at the same time | **All events** console: create (copy venue or template), switch, edit dates/status, archive/delete, entry link per event, live “online now” per event. Data, channels, storage and permissions are separated per event |

## 3. Market research – what other platforms offer
Sources reviewed (Dec 2026): vFairs, Airmeet, Hubilo, ON24, BigMarker, Kaltura, Cvent, Wordly, G2/TechRadar round-ups.

| Feature seen in the market | Who | Added here? |
|---|---|---|
| 3D lobby / halls / booths | vFairs | ✅ (pre-rendered scenes + editor) |
| Raise hand / invite to stage, host approves | Airmeet, Kaltura | ✅ |
| Live captions & AI audio translation | BigMarker, ON24, Wordly, Kaltura | ✅ captions + translated subtitles + AI voice |
| Live Q&A with upvotes, polls, emoji reactions, group chat | ON24, Cvent, Airmeet | ✅ |
| Gamification – points & leaderboard | vFairs, Airmeet | ✅ |
| Booth analytics: visitors, downloads, leads, lead export | vFairs | ✅ |
| Engagement / lead score per attendee | Hubilo | ✅ (points + journey) |
| Attention / drop-off analytics, session heatmaps | Airmeet | ✅ attention checks + active/away minutes |
| Certificates (CME/CPD) based on attendance | requested in Hubilo reviews | ✅ auto certificate if ≥ X % active |
| Pre-approved / invite-only registration | most | ✅ invites + CSV |
| Announcements / push to session | vFairs, Airmeet | ✅ (soft “Join now” or force-move) |
| Recording / on-demand after event | most | ✅ recording URL shown after session ends |
| Reusable templates for the next event | — | ✅ export / import event package |
| AI matchmaking, AI summaries, breakout rooms, 1:1 video | Airmeet, Kaltura, vFairs | ⏭ next phase (see §6) |

## 3b. Gap check against the current platform (vehub.live / Craft Collective)
Features found in the existing platform and how this build covers them:

| Existing platform | This build |
|---|---|
| Lobby, Auditorium, Help Desk, Resource Center, Networking Lounge, Exhibition Zone | ✅ same zones, now Blender-rendered, editable from admin |
| Intro “Click here to enter” video, background music with volume | ✅ intro video, background music toggle |
| Welcome popup | ✅ welcome card with quick actions |
| Agenda / My Agenda | ✅ agenda + bookmark “My agenda” + add to calendar (.ics) |
| Speakers with bio & documents | ✅ speakers page (bio, their sessions) |
| Attendees list, send/receive requests, My business cards | ✅ attendee directory, business-card exchange, contacts export |
| AI Room (preferred attendees / exhibitors), Update AI profile | ✅ AI room matchmaking from interests + “looking for”, editable profile |
| Group chat, attendee chat, help chat | ✅ lounge chat, 1:1 messages, help desk chat |
| Networking tables | ✅ lounge tables with seats, table chat, audio/video via LiveKit |
| Booth: brochures, videos, products, purchase enquiry | ✅ |
| Book an appointment / My meetings | ✅ 30-min slots, exhibitor confirms, meeting chat, calendar file |
| Exhibitors finder | ✅ search by name, product, region |
| Briefcase | ✅ save any brochure/video, open later |
| Polls, Ask a question | ✅ live polls, Q&A with upvotes |
| Quiz, Feedback | ✅ quiz (scored, adds leaderboard points), feedback forms with ratings, results + CSV |
| E-poster gallery, vote | ✅ gallery from media tagged “poster”, one vote per person, top voted |
| Leaderboard with criteria | ✅ leaderboard + “how to earn points” |
| Notifications | ✅ announcements, live toasts for requests/meetings/quizzes |
| FAQ, social media links | ✅ admin-editable FAQ & links |
| Open jobs / job applicants | ⏭ not added (job-fair specific) – can be added as a booth tab |
| Zoom/YouTube for live | ➕ replaced by built-in stage: raise hand → mic, translation, seat map, attention checks |

## 4. Architecture
```
Browser (React + Vite + Tailwind)
 ├─ Attendee app: scenes (image/video + touch points + screen slots), booths, lounge, help desk, stage
 ├─ Admin app: live map, scene editor, media, booths, sessions/live control, users, leads, chats, reports, settings
 └─ Backend adapter
      ├─ DEMO: localStorage + IndexedDB + BroadcastChannel (multi-tab testing, no server)
      └─ SUPABASE: Postgres (RLS) · Auth · Realtime (presence, broadcast, DB changes) · Storage · Edge Functions
LiveKit (WebRTC SFU) – audio/video, mic permissions changed server-side when a hand is approved
Translation – Chrome on-device Translator API (free) → fallback edge function (Google Translate)
```
Security model (Supabase): every table has row-level security; only Super Admin edits scenes/settings; staff (admin + moderator) approve/block and send commands (ping, move, kick); exhibitors can edit only their own booth and see only their own leads/chats; attendees can only write their own activity. Organiser commands go through a table guarded by RLS, so attendees cannot kick or ping each other. Caption channels can only be written by speakers/staff.

## 5. Scale notes
- Up to ~1,000–2,000 concurrent people per session: everyone on LiveKit WebRTC (sub-second, anyone can be given the mic).
- Bigger: LiveKit egress to HLS for passive viewers (5–10 s delay); people who raise hands join WebRTC when approved.
- Seat map: tested design for ~100–300 seats per room; for thousands, switch to blocks/sections with zoom.
- Presence uses Supabase Realtime presence (one channel). For very large events, shard by zone.

## 6. Next phase (suggested)
1. Server-side speech-to-text from the LiveKit audio (Deepgram / Google / Sarvam for Indian languages) so captions work in every browser and for audience speakers too.
2. Premium neural voices (e.g. ElevenLabs) for the translated audio track instead of browser TTS.
3. LiveKit recording/egress → auto-publish recording to the stage after the session.
4. 1:1 video meetings in the lounge; breakout rooms.
5. AI session summary + transcript download.
6. Billing per event / per client and custom domains per event.
