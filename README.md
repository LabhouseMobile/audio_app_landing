
## 🚀 Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## 📱 Testing on Mobile Devices (Android & iPhone)

To test the app on real Android and iPhone devices, you can do it by Local Network access:

1. **Start the dev server with network access:**
   ```bash
   npm run dev:mobile
   # or
   yarn dev:mobile
   ```

2. **Find your local IP address:**
   - **macOS/Linux:** Run `ifconfig | grep "inet " | grep -v 127.0.0.1` or `ipconfig getifaddr en0`
   - **Windows:** Run `ipconfig` and look for IPv4 Address

3. **Connect your mobile device:**
   - Ensure your phone/tablet is on the **same Wi-Fi network** as your computer
   - Open a browser on your device and navigate to: `http://YOUR_IP_ADDRESS:3000`
   - Example: `http://192.168.1.100:3000`

4. **Test device detection:**
   - The app automatically detects Android/iOS devices via user-agent headers
   - You should see "Download for Android" on Android devices
   - You should see "Download for iPhone" on iOS devices

## 🧪 Tests

```bash
npm test
```

Runs the `node:test` unit tests (`app/**/*.test.mjs`). Needs a patched Node: 22.23.4+ within 22.x or 24.22.1+ within 24.x, the same range as `engines` in `package.json`.

## 📄 Shared PDFs

`/api/shared-pdf/<shareId>` streams the PDF of a share link from Firebase Storage with the Admin SDK. The browser only sends the shareId and never receives a Storage URL or path, so removing a share link stops its PDF at once.

- The path comes from `pdfFile.storagePath` on the recording, or from the legacy `pdfFile.pdfPath` download URL (parsed, never fetched).
- It is only read when it is inside `users/<link owner>/` (`app/lib/shared-pdf/storage-path.ts`), because users can edit their own recording documents and the Admin SDK ignores `storage.rules`.
- The bucket is chosen from the Firebase project: `audiolabhouse` → `audiolabhouse.appspot.com`, `audiodevlabhouse` → `audiodevlabhouse.firebasestorage.app`. Any other project gets no PDFs.
- Files over 100 MB or with a `Content-Encoding` are refused, and nothing is decompressed.
- Every failure is the same empty 404. Responses are `Cache-Control: private, no-store`.

The service account the site runs as needs `roles/storage.objectViewer` on its environment's bucket.

## 🔑 Firebase credentials

`app/lib/firebase/admin-init.ts` decides how `firebase-admin` authenticates:

- `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` all set: that service account key.
- Otherwise: the Cloud Run runtime service account. `FIREBASE_PROJECT_ID`, if set, picks the Firebase project; if not, it's the GCP project the service runs in.

The prod service sets none of them. The dev service runs in the prod GCP project, so it must set `FIREBASE_PROJECT_ID=audiodevlabhouse`, or it would read prod Firestore.

## 🛡 Load balancer and rate limits

In production, `sh.summary.ai` and `sh.summaryai.app` reach this service through a load balancer with a Cloud Armor policy. Both are defined in the `audio_app` repository (`infra/landing_edge`, with its own README), not here. Two things in this repository depend on them:

- **Routes.** The policy's rules name three paths: `/api/shared-pdf/` and `POST /api/toggle-action` each have their own limit per IP, and `/_next/static/` is not counted. Everything else shares a general limit. The numbers are in `infra/landing_edge/environments/prod.tfvars`. If you rename one of these routes, or add one that needs its own limit, change `infra/landing_edge/main.tf` in `audio_app` too: nothing fails otherwise, the route just falls to the general limit.
- **Ingress.** The Cloud Run service's ingress is `internal-and-cloud-load-balancing`, so its `run.app` URL doesn't answer and nobody can skip the limits. A deploy must keep that setting. After changing how the service is deployed, check it:

  ```bash
  gcloud run services describe audio-app-landing --region europe-west1 --project audiolabhouse --format='value(metadata.annotations."run.googleapis.com/ingress")'
  ```

The dev service (`audio-app-landing-dev`) has no load balancer: the dev app links to its `run.app` URL.

## 🛠 Tech Stack

- [Next.js](https://nextjs.org/)
- [React](https://reactjs.org/)
- [Vercel](https://vercel.com/) for deployment

## 📚 Learn More

To dive deeper into Next.js, check out the following resources:

- [Next.js Documentation](https://nextjs.org/docs)
- [Learn Next.js](https://nextjs.org/learn)

## 📄 License

This project is [MIT](https://choosealicense.com/licenses/mit/) licensed.
