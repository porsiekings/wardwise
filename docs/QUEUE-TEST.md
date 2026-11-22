# Gate queue test with real people (PRD section 18)

The PRD asks that **gate officers complete a full queue test of 100 students without confusion**. The computer test (`e2e/queue.spec.ts`) proves the system keeps up. This guide is for the human part, done with real gate staff. Use **demo data only** until the owner approves real data in writing.

## Before the day

1. Sign in as a school admin at the demo school.
2. **Cards**: use **Print cards** to print 100 demo ID cards as a PDF. Cut them out, or scan them straight from the sheets.
3. Charge the gate phone, and have a handheld scanner if the school will use one.
4. Ask 2 or 3 helpers to play the students, each with a handful of cards.

## On the day (about 15 minutes)

1. The gate officer signs in on the gate phone. The gate screen opens by itself.
2. Start a timer. The helpers walk past in a line, showing one card each, as at 7:30 am.
3. The officer scans each card with the phone camera or the handheld scanner.
4. Mix in on purpose:
   - one card shown twice in a row (the screen should say "Already scanned"),
   - one blocked card (a red "Card disabled" screen),
   - one student without a card (the officer taps **Search** and picks a reason).
5. Stop the timer after the 100th card.

## What "passed" means

- All 100 done in **under 10 minutes**.
- The officer **never had to ask** what a screen meant.
- On **Today at the gate**, "In school" shows every student scanned.
- In **Messages**, each parent has a practice message (nothing goes to a real phone).

## Write down

Time taken, any screen that caused a pause or a question, and the phone model. Send these to the owner. They decide whether the gate is ready for the pilot.
