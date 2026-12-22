# Crease Auction

A responsive cricket auction floor for player registration, team purses, live bids, undo/redo, and printable squad reports.

The public website is published at **https://arijitlaha10.github.io/crease-auction/**.

## Run locally

```sh
npm install
npm run dev
```

The app opens with a sample auction and saves changes in this browser. You can try the auction controls without configuring a service.

## Android APK

The Android wrapper is built with Capacitor. To build locally, install Android Studio and the Android SDK, then run:

```sh
npm run build:android
cd android
./gradlew assembleDebug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Alternatively, run **Build Android APK** from the repository's Actions tab and download the `crease-auction-android-debug` artifact. This is a debug APK for direct testing, not a Play Store-signed release.

## Enable shared live auctions

Live sharing uses Supabase (database, authentication, and Realtime).

1. Create a Supabase project.
2. In **Project Settings → API**, copy the Project URL and anon/public key into a new `.env.local` file, following `.env.example`.
3. Run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL Editor.
4. In Supabase Auth settings, configure the site URL and allowed redirect URLs for your deployed site. For quick testing, disable email confirmation or confirm the signup email before signing in.
5. Restart the dev server. Use **Share live → Create account & go live** (or sign in) to publish. Copy the spectator link; viewers can open it in a browser without an account.

Only a signed-in auction owner can create and update auctions. Published auction state is readable to anyone with the app, so do not put private information in player/team records. The public link is intended for spectators; keep the owner account private. Do not expose a Supabase service-role key in the browser.

To enable Supabase on the published site, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as GitHub Actions repository secrets, then rerun the deploy workflow. Add the deployed URL to Supabase Auth's allowed URLs. Never use a Supabase service-role key in the browser. Use **Export report** to open Results, then **Download PDF** / **Print / Save as PDF** to produce a team-by-team report.
