# Noah Israel beat store

A real store with its own admin window.

- Your store:  https://YOUR-SITE/
- Your dashboard (separate window, password protected):  https://YOUR-SITE/admin

In the dashboard you can add, edit, hide and delete beats and sound kits, upload audio and cover images
from your computer, change all page text, the accent color, license names and prices, and your PayPal
username. A live preview sits next to the editor. Click **Save & publish** and the live store updates
instantly. No re-uploading files.

## 1. Try it on your computer (2 minutes)

1. Install Node.js 18 or newer from https://nodejs.org
2. Open a terminal in this folder and run:

   Mac / Linux:
       ADMIN_PASSWORD="pick-a-long-password" node server.js

   Windows (PowerShell):
       $env:ADMIN_PASSWORD="pick-a-long-password"; node server.js

3. Open http://localhost:3000 (store) and http://localhost:3000/admin (dashboard).

## 2. Put it online

You need a host that runs Node.js AND keeps a permanent disk, because your uploads and store data
are saved in the data folder. Free plans that wipe the disk on restart will delete your beats.

Good options: Railway (add a Volume), Fly.io (add a Volume), Render (paid plan with a Disk),
or any small VPS.

Settings to add on the host (Environment Variables):

- ADMIN_PASSWORD   your dashboard password, at least 8 characters (use a long one)
- DATA_DIR         the path of the permanent disk, for example /data
- PORT             usually set by the host automatically

Start command: `node server.js`  (or `npm start`)

Use HTTPS (every host above gives you it free). Then point your own domain at it from the host's settings.

## 3. First things to do in the dashboard

1. Licenses & payments: add your PayPal username (from paypal.me/yourname) and your contact email.
2. Beats: click New beat, fill it in, upload a short preview, Save & publish.
3. Sound kits: same idea, with a price and a cover image.

## Selling and delivery

Checkout opens PayPal (PayPal balance, debit or credit card) with the cart total filled in, or a Stripe
Payment Link if you add one to a beat. PayPal does not tell the store when someone pays, so you get
PayPal's payment email and send the files yourself. Never upload full WAV files or kit zips as
previews: preview files are public. Send purchased files by email or a private download link.

## Backups

Everything lives in the data folder (store.json and uploads). Copy that folder to back up.

## If Railway keeps showing "Crashed"

Open your service > Deployments > the latest one > Deploy Logs and read the last lines. The app now
prints a plain-English reason (missing ADMIN_PASSWORD, Volume path mismatch, Node too old).
Also check that package.json and server.js are at the TOP of your GitHub repository, not inside an extra
folder. If they are inside a folder, set Railway > Settings > Root Directory to that folder's name.
