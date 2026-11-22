# Showing Wardwise on your laptop

A step-by-step script for walking someone through everything built so far (Stages 0 to 10), on this laptop. About 30 minutes. Everything is **demo data and practice messages**: no real child, parent or phone is involved.

## Part 1: start Wardwise (about 3 minutes)

Do this each time you turn the laptop on. Open **PowerShell** in the `wardwise` folder.

1. **Start Docker Desktop** from the Start menu. Wait until the bottom-left corner says "Engine running".
2. Start the database:

   ```bash
   npm.cmd run db:start
   ```

3. Start the app (leave this window open while you show it):

   ```bash
   npm.cmd start -- -p 3002
   ```

4. In Chrome or Edge, open **http://samdeb.localhost:3002**. If the Samdeb School website appears, you're ready.

Only if Claude has changed the code since you last did this, run `npm.cmd run build` once before starting it. (Port 3002 is used because another app on this laptop uses 3000.)

**The sign-in details** are in two files in the `wardwise` folder, never saved to GitHub:
- `demo-accounts.local.md`: every demo person (proprietor, admin, teacher, gate officer, parent, student) and their password.
- `.env.local`: your own owner console account (`OWNER_EMAIL` and `OWNER_PASSWORD`).

**Tip:** use a separate Chrome profile or an Incognito window for each person you sign in as, so you can be the admin and the gate officer at the same time.

**Before the demo:** install **Google Authenticator** (free, Play Store) on your Android phone. The proprietor and admins need it to sign in (two-step sign-in).

## Part 2: the walkthrough

### 1. The school's public website (Stage 3)
- Open **http://samdeb.localhost:3002**: the homepage, with the motto, houses, a day at school, news and gallery.
- Show **About**, **Admissions**, **News**, **Gallery** and **Contact**.
- Point out: no child's details are ever on the public website.

### 2. The Wardwise owner console (Stage 1)
- Open **http://console.localhost:3002/sign-in** and sign in with `OWNER_EMAIL` and `OWNER_PASSWORD` from `.env.local`.
- Show the list of schools (Samdeb, Echelon) and open **Samdeb School**: its details, the proprietor, two-step status, and **usage** (counts only, never names).
- Show **Log**: everything the owner does is recorded.

### 3. Signing in, with two-step (Stages 2 and 10)
- Open **http://samdeb.localhost:3002/sign-in** and sign in as the **school admin** (Tunde Bakare).
- The first time, Wardwise asks you to set up two-step:
  1. Tap **Show my QR code**.
  2. In Google Authenticator, tap **+** and **Scan a QR code**, then point the phone at the screen.
  3. Type the 6 digits the app shows, then **Turn on two-step**.
  4. 10 backup codes appear. Write them down, then tap **I've saved my codes**.
- Next time, it only asks for the 6-digit code.
- Point out: until the code is entered, the admin can see nothing of the school's.

### 4. The admin's home: the live dashboard (Stage 9)
- **Right now:** in school, gone home, late, not in yet. It updates by itself every 30 seconds.
- Parent messages that failed today, absence alerts, the last gate scan, and the 4-week attendance trend.

### 5. Students and parents (Stage 4)
- **Students**: search, filter by class, and open a student's record (details, parents, attendance, ID card).
- **Add a student**: fill in a made-up child and parent (use a fake phone like 0800 000 0123).
- **Import**: a spreadsheet of many students at once.
- **Download this list (Excel)**: every download goes in the audit log.

### 6. ID cards (Stage 5)
- **ID cards** → **Print cards**: a PDF of bank-card-sized cards with QR codes.
- Open one student → **ID card** → **Replace card**: the old card is blocked at once.
- Point out: the QR code holds a random code, never the child's name or number.

### 7. The gate (Stage 6), with a second person
- In a second window, open **http://samdeb.localhost:3002/sign-in** and sign in as the **gate officer** (Musa Ibrahim, with his phone number). The gate screen opens by itself.
- **Scan a card:** open the cards PDF on your phone and hold it up to the laptop's camera (tap **Camera**), or tap **Search**, pick a student and a reason (manual check-in).
- Green "Checked in" (with "Late" after 7:45 am), the same card again says "Already scanned", a blocked card is red.
- Go back to the admin's window: the dashboard numbers change within 30 seconds.

### 8. Parent messages, practice only (Stage 7)
- Admin → **Messages**: "practice phones" show exactly what each parent would receive on WhatsApp, with delivery status.
- **Settings → Message wording**: change the words of a message.
- Point out: nothing is sent to a real phone until you approve it in writing.

### 9. Attendance and reports (Stage 8)
- **Reports**: a class's attendance, downloaded as Excel and PDF.
- **Settings → Terms and holidays**: add a holiday (no "absent" alerts that day).

### 10. Settings (Stage 9)
- **Settings**: every school setting in one place, including the school times (late after 7:45, closing 4 pm, Friday 1 pm) and **Your sign-in** (backup codes left).
- Sign in as the **proprietor** (Adaeze Okafor) to show that only the proprietor can change the school's name.

### 11. The teacher, the parent and the student (Stages 4, 8 and 9)
- **Teacher** (Funmi Adeyemi): sees only their own class, live ("Your class right now"), and its reports. No two-step needed.
- **Parent** (Hauwa Lawal, signs in with her phone number): sees her child's status today ("In school since 7:42 am").
- **Student**: sees their own details.

### 12. The audit log (Stage 2)
- Admin → **Audit**: every sign-in, change, download and view of a child's record, in plain English. Nobody can change or delete it.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| "This site can't be reached" | The app isn't running: start it again (Part 1, step 3). |
| Pages error, or sign-in fails straight after turning the laptop on | Docker Desktop or the database isn't running: Part 1, steps 1 and 2. |
| "That code didn't work" at two-step | Type the newest code in Google Authenticator (it changes every 30 seconds). |
| Lost the phone with the authenticator | Use a backup code ("Lost your phone?"), or sign in as the proprietor and reset the admin's two-step from **People**. |
| A demo password doesn't work | Claude can make fresh demo accounts (`npm.cmd run demo:accounts`), and the new passwords appear in `demo-accounts.local.md`. |
