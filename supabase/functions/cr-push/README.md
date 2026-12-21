# cr-push — notifications for CR approvals

Sends a notification to the O&M Lead's phone / computer when a CR is sent for his approval,
and to the originator when it is approved or not accepted. Free (uses the browsers' own push services).

Without it, CORE still shows the red badge, the "Waiting for your approval" list and a notification
while CORE is open.

## Install (once)
1. CORE → CR → Settings → **Phone notifications** → **Create notification keys**. Copy the two keys shown.
2. Supabase Dashboard → Edge Functions → **Deploy a new function** → name it `cr-push`, paste `index.ts`, Deploy.
3. Edge Functions → **Secrets** → add `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` (the two keys from step 1).
4. Each person who should be notified (e.g. the O&M Lead) opens CORE on his phone and presses
   **🔔 Notify me on this device** on the CR page, then allows notifications.
   - iPhone: first add CORE to the Home Screen (Share → Add to Home Screen) and open it from there (iOS 16.4 or later).
   - Android / computer: works in Chrome or Edge directly.

## Safety
- The notification text is built by the function from the CR itself — the site cannot send arbitrary messages.
- The private key lives only in the Supabase secret.
