# Christmas Showdown

A Christmas party game show with 27 games. One person hosts from a computer, the TV shows the game, and guests can play from their phones.

| Page | Who uses it |
| --- | --- |
| `index.html` | Guests, on their phones |
| `host.html` | The host. Needs the host PIN |
| `tv.html` | The TV. Opened from the host page |

## Hosting a party

1. Open `host.html`, enter the host PIN and create an event.
2. Connect the computer to the TV and set the display to **extend**, not mirror. Select **Open TV screen**, move that window to the TV and double-click it to fill the screen.
3. Guests scan the QR code. Add anyone without a phone on the People tab.
4. Choose a game and follow the gold button. The space bar presses it for you.

The full guide is on the host page, under **Settings and help**.

## How it works

- The site is plain HTML, CSS and JavaScript with no build step. Any static web host can serve it.
- `js/engine.js` holds the rules and scoring for every game. It runs in the host's browser.
- The host's browser sends the server two things: its private state, and a public view that contains only what may be shown. The TV and phones can read only the public view, so answers aren't sent before the host reveals them.
- Guess the Logo starts gift-wrapped, and pieces of paper come off in step with the timer on every screen. The host can peel more, unwrap it all, or switch the wrapping on or off for any game with pictures. Right answers there also score more the sooner they arrive, up to double. Paused time is not counted.
- Games that used to need typing show four answers to tap. Each question can carry its own wrong answers (`w`), and the app fills any gaps. The choices are shuffled, and nothing sent to the TV or phones says which one is right until the reveal. The host can switch a game back to typing on the Questions tab.
- Team games (lyrics, emojis, cartoons, movie scenes, songs, mysteries) are spoken: the TV shows only the clue, teams say the answer out loud, and the host taps who got it. If a team is stuck, the host can show four options for that question, which is then worth half. The host can switch on four choices per game on the Questions tab. Cartoon Nostalgia shows a description only; its pictures can be switched back on there too.
- `supabase/schema.sql` is the database. Votes, deadlines and the one-vote rule are enforced there. The tables can't be read directly.
- If the internet drops, the host and a TV window on the same computer keep working. Phones reconnect when it comes back.

## Setting up your own copy

1. Create a Supabase project and run `supabase/schema.sql` in its SQL editor.
2. Put your project's URL and publishable key at the top of `js/common.js`.
3. In the SQL editor, set the host PIN and load a question bank. The bank isn't in this repository because it contains the answers.

   ```sql
   insert into xms_settings (id, pin_hash) values (1, extensions.crypt('your-pin', extensions.gen_salt('bf')));
   insert into xms_bank (id, data) values (1, 'your question bank as JSON');
   ```

## Pictures

Pictures come from Wikimedia Commons, Openverse and Flickr under open licenses or in the public domain. The credit for each one appears on the TV when the answer is revealed. Brand logos belong to their owners and are used only as quiz clues.

Before publishing a change, run `node stamp.mjs`. It gives the scripts and stylesheets a new version, so a refresh always loads a matching set.
