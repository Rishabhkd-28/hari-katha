# Hari Katha

Keep only the part of a YouTube video that moves you: paste a link, mark start and end, title it, file it in folders, and replay it as Reels, in a 16:9 Watch view or full-screen landscape.

## Run it

YouTube's player only works when the site is opened from a web address, not by double-clicking `index.html`.

```
cd hari-katha
python -m http.server 8000
```

Open http://localhost:8000 on your laptop.
To try it on your phone, put both on the same Wi-Fi and open `http://<your-laptop-IP>:8000`.

## Put it online (free)

- Netlify: drag the `hari-katha` folder onto https://app.netlify.com/drop
- or push it to GitHub and connect the repo to Netlify or Vercel.

## Upload my video (trim + keep on your YouTube channel)

Open **Upload video** in the menu. Choose a video from your device, mark the part, then:

- **Trim and download**: cuts the part in your browser and saves it as a file. Works with no setup.
- **Trim and upload to YouTube**: cuts the part and uploads it to your channel as **Unlisted**, then adds it to Hari Katha like any clip. Needs the one-time setup below.

The video is cut inside your browser (ffmpeg.wasm in `vendor/ffmpeg`), so only the short clip is ever uploaded.
**Fast** cut is instant but may start a few seconds early (it cuts at the nearest keyframe). **Exact** cut starts on the exact second but takes longer.

### Connect your YouTube channel (one time, about 10 minutes)

1. Go to https://console.cloud.google.com and create a project (for example "Hari Katha").
2. **APIs & Services > Library**: search **YouTube Data API v3** and click **Enable**.
3. **APIs & Services > OAuth consent screen** (Google Auth Platform): choose **External**, fill in the app name and your email. Under **Audience / Test users**, add your own Google account.
4. **APIs & Services > Credentials > Create credentials > OAuth client ID**:
   - Application type: **Web application**
   - Authorised JavaScript origins: `http://localhost:8000` (and later your Netlify address, e.g. `https://your-site.netlify.app`)
5. Copy the **Client ID** (ends in `.apps.googleusercontent.com`) into `js/config.js`:
   ```js
   window.HARI_KATHA_CONFIG = { googleClientId: 'YOUR-ID.apps.googleusercontent.com' };
   ```
6. Reload Hari Katha, open Upload video and press **Connect**.

### Important: the "private lock"

YouTube locks videos uploaded through a new, **unverified** Google project to **Private**, and private videos cannot play inside Hari Katha. If that happens, Hari Katha tells you. Two ways around it:

- **Now:** use **Trim and download**, upload the file in YouTube Studio as **Unlisted**, and paste its link in "Already uploaded it yourself?".
- **For good:** apply for the free YouTube API compliance audit: https://support.google.com/youtube/contact/yt_api_form . Once approved, uploads stay Unlisted and the one-click flow works.

Limits: 100 uploads a day per project; files up to 256 GB. Upload only videos you own or have permission to use.

## Files

- `index.html`: page shell
- `css/style.css`: all styles, light and dark theme
- `js/app.js`: everything else (storage, router, editor, watch, reels, upload, folders, settings)
- `js/config.js`: your Google Client ID for YouTube uploads
- `vendor/ffmpeg/`: the in-browser video cutter (ffmpeg.wasm, LGPL/GPL)

## Good to know

- Clips are saved in this browser (IndexedDB). Use Settings > Download backup to move them to another device.
- Only the video ID and the start and end times are stored; videos play through YouTube's official player.
- Some videos block playing outside YouTube; Hari Katha tells you when that happens.

Keyboard: Watch view: Space play/pause, ← → skip 5 s, F full screen, N/P next/previous. Reels: ↑ ↓ move, Space pause, M sound, L like.

## Hosting (Vercel)

Live at https://hari-katha.vercel.app. Config is in `vercel.json`.
Pushing to GitHub (`git add -A && git commit -m "..." && git push`) runs a local git hook that deploys to Vercel.
To deploy by hand: `vercel deploy --prod`.

## Installing and syncing

- Install: use the install icon in the app (or "Add to Home Screen" on iPhone).
- Sync: tap the sync icon once per device and sign in with the same Google account. Clips are kept in a private app-data file in your own Google Drive.
