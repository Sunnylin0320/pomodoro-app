# Panda Pomodoro user guide

How to use Panda Pomodoro, from your first timer to focusing with a friend.
Open the app at **[pomodoro-app-bay-nine.vercel.app](https://pomodoro-app-bay-nine.vercel.app/)**.
You can also press **Help** in the top bar of the app for a short version of this guide.

<p align="center">
  <img src="screenshots/guide-home.png" alt="The home screen: the Panda Pomodoro header with Help and Log out, the panda scene, a task box with 'Thesis', a 25:00 timer, and Start, Reset and Skip buttons" width="720">
</p>

- [Getting started](#getting-started)
- [The focus timer](#the-focus-timer)
- [Accounts (optional)](#accounts-optional)
- [Your stats](#your-stats)
- [Weekly review (AI)](#weekly-review-ai)
- [Focus together](#focus-together)
- [Your data](#your-data)
- [Troubleshooting](#troubleshooting)

## Getting started

You don't need an account. Open the app and press **Start**.

To use it like an app, add it to your home screen or desktop:

- **iPhone or iPad:** open it in Safari, tap the Share button, then **Add to Home Screen**.
- **Android:** open it in Chrome, then choose the install option in the browser menu.
- **Computer:** in Chrome or Edge, use the install button at the end of the address bar.

After the first visit it works offline too.

Press **Help** in the top bar at any time for a quick reminder of how everything works.

<p align="center">
  <img src="screenshots/guide-help.png" alt="The How it works dialog: short notes on the timer, your stats, Focus together, the weekly review and installing the app, with a Got it button" width="560">
</p>

<p align="center">
  <img src="screenshots/guide-phone.png" alt="The app on a phone: the same header, panda scene, task box and timer in one column" width="300">
</p>

## The focus timer

1. **Type what you're working on** (optional), for example "Thesis". It is saved with the session,
   and you can change it after the timer has started.
2. Press **Start**. You focus for **25 minutes**. While you work, the sun sets and the panda gets tired.
3. When time is up, a soft chime plays and a card asks what's next. Press **Start break**
   (or Enter) for a **5-minute** break. During the break, the panda eats its cheeseburger and then falls asleep.

The other buttons:

| Button | What it does |
|---|---|
| **Pause** | Stops the countdown. Press **Resume** to carry on |
| **Reset** | Starts the current focus or break again from the top |
| **Skip** | Jumps to the next mode (focus to break, or break to focus) |

Good to know:

- **Only finished focus sessions count.** A session you reset or skip is not saved. Breaks are never saved.
- **You can close the tab.** The countdown carries on, and a session that ends while the app is
  closed still counts.
- The browser tab shows the time left, so you can check it from another tab.

## Accounts (optional)

Without an account, everything works and your history stays on this device.
Press **Log in**, then **New here? Sign up**, to make one. With an account:

- Your focus sessions follow you to other devices.
- You can see your stats for the last 7 or 30 days, and get a weekly review.
- The first time you log in on a device, the app offers to **add your earlier sessions**
  from that device to your account.

If you finish a session while offline, it shows straight away, marked **Not synced**,
and is sent to your account when you're back online.

## Your stats

Log in to see your stats: next to the timer on a computer, and under it on a phone.

- **Today:** each finished session, with its task and length.
- **Last 7 days:** focus time per day. Switch to **Month** for the last 30 days.
  Days are counted in your own time zone.

<p align="center">
  <img src="screenshots/guide-stats.png" alt="The stats: a bar chart of the last 7 days with 3h 20m over 8 sessions, and below it a Weekly review card with an AI tag, the dates 19 Dec to 25 Dec, a headline, two highlights and a suggestion for next week" width="420">
</p>

## Weekly review (AI)

The weekly review is a short note about your last 7 days, written by Claude, an AI model.
It gives you a headline, two or three highlights, and one suggestion for next week.
The screenshot above shows an example.

1. Log in, then scroll down to **Weekly review**.
2. Press **Weekly review** and wait a few seconds while it is written.

How it works:

- **One review every 7 days.** After a review is written, you see the same review for 7 days.
  After that, pressing the button writes a new one about your latest 7 days.
- **It needs some focus first.** If you have no finished sessions in the last 7 days, the card says so
  and no review is written. Finish a Pomodoro, then press **Try again**.
- **What Claude sees:** your focus totals for each of the last 7 days, and your task names with
  how long you spent on each. It doesn't see your email address or your name.
- Reviews are written by AI, so read them as friendly suggestions, not facts.

## Focus together

Focus at the same time as a friend, with one shared timer. Neither of you needs an account.

<p align="center">
  <img src="screenshots/guide-together.png" alt="The Focus together dialog: a nickname box with 'Sunny', a Create a room button, and a box to join with a 6-digit code" width="560">
</p>

1. Press **Focus together** under the timer.
2. Type a nickname and press **Create a room**. You get a **6-digit code**.
3. Send your friend the code, or press **Copy invite link** and send the link.
4. Your friend opens the link, or presses **Focus together** and enters the code under **or join with a code**.

In a room:

- There is one timer for both of you. Either person can start, pause, reset or skip,
  and both screens change at once.
- You see two pandas. If your friend closes the app or their phone goes to sleep,
  their panda fades and their name says **away**.
- When a focus session ends, it is saved to each person's own history, as when focusing alone.
- A room holds two people. Press **Leave** when you're done. Once you leave, you can't come back
  to that room, so make a new one next time.

## Your data

- Only you can see your sessions, stats and reviews.
- Your account stores your email address, your display name, and your focus sessions
  (task name, start time and length). Passwords are stored hashed, never as plain text.
- Without an account, your history is saved only in this browser.
- A room keeps no history. It only passes the shared timer between the two of you.

## Troubleshooting

| You see | What to do |
|---|---|
| "The review isn't available right now. Try again later." | The AI service is busy, or the daily limit is used up. Try again later |
| "No focus in the last 7 days yet." | Finish a 25-minute focus session, then press **Try again** |
| "A new version is ready." | Press **Reload** to update. It never interrupts a running session |
| A session marked **Not synced** | You were offline. It is sent when you're back online |
| No chime when a timer ends | Press **Start** at least once in the tab, and check your volume. Browsers only play sound after you have used the page |
