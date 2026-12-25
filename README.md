# Pratishtha Premier League

The fifth-edition site runs on a static host with plain HTML, CSS and JavaScript. It uses `data/tournament.json` for tournament updates and `data/players.json` for player profiles. Home shows the organising committee. The schedule lists 14 fixtures with dates, times, venues, and statuses.

## Preview locally

In VS Code with the Python Debugger extension, select **Run PPL5 locally** under **Run and Debug**. Press **F5** to start the preview server in the integrated terminal with the Python debugger attached. Open `http://127.0.0.1:8000/` in your browser when you want to see the site. Use **Shift+F5** to stop the session. Use your browser’s developer tools for the site’s JavaScript. [VS Code Python debugging](https://code.visualstudio.com/docs/python/debugging)

You can also run the following in PowerShell from this folder and open `http://127.0.0.1:8000/` in a browser. Press `Ctrl+C` in PowerShell to stop the preview.

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Use the preview URL so the pages can request the tournament and player data over HTTP.

## Live player auction

### Publish final results without the auction server

After closing the auction, run the exporter from the PythonAnywhere checkout. It reads the database and writes only the public auction fields used by the site.

```bash
cd ~/ppl5
python3 -B -m scripts.export_auction_results --db ~/ppl-auction-private/auction.sqlite3 > ~/auction-results.json
```

Download the resulting JSON and add it as `data/auction-results.json`. In `data/auction.json`, set `"resultsUrl": "./auction-results.json"`. Publish the frontend changes, JSON export and configuration together. Auction, Teams, Players, and individual profiles will read the static results. Verify the published squads, sales, and manually added player profiles before disabling the PythonAnywhere web app. Keep the SQLite backup privately if you need to reopen or audit the auction.

### Run the live auction

**Auction** in the site navigation shows the current lot, team purses and confirmed results. Use **Organiser access** at the top of the Auction page or bookmark `auction.html?view=organiser` to sign in directly. The organiser page opens without requesting a spectator seat. Confirmed sales and reversals also update the Teams page.

The public Auction page refreshes every 45 seconds. The Teams page loads confirmed assignments when opened or when you select **Refresh squads**. The organiser sees the result of each action as soon as the API confirms it.

During live bidding, the auction page shows the number of active spectator sessions. Set `viewerLimit` in `data/auction.json` for the API host to change the default of 50. A seat expires after 135 seconds without a refresh. When the live feed is full, new spectators see a capacity message and retry every 45 seconds. Organiser sessions bypass the cap, and confirmed rosters and final auction history stay publicly available.

For a local preview, run these commands from the repository root in PowerShell. Use a temporary password of at least 12 characters.

~~~powershell
$env:AUCTION_PASSWORD = (New-Object PSCredential 'organiser', (Read-Host 'Auction password' -AsSecureString)).GetNetworkCredential().Password
python -m server.auction --port 8000
~~~

Open `http://127.0.0.1:8000/auction.html`. The preview stores auction data in `.auction/auction.sqlite3`. The normal static preview can show the rest of the site without the auction service.

For a rehearsal, start the preview with a separate database. Choose a new filename to start over.

~~~powershell
$env:AUCTION_DB = Join-Path $PWD '.auction/trial.sqlite3'
python -m server.auction --port 8011
~~~

Open `http://127.0.0.1:8011/auction.html`. Use the temporary organiser password and dummy contact details. Manual entries, bids, sales and corrections stay in the trial database. The Python preview connects to its own API even when the published website is configured to use an external API.

- Set the starting purse and minimum squad size in `data/auction.json` before opening the auction. Existing team assignments count toward the minimum. Unassigned public players other than captains are eligible. The service saves a snapshot of the rules and player pool when the organiser opens the auction.
- Use **Add player manually** to enter a public name, availability from 0 to 100 percent, and both email and WhatsApp details. The organiser can add players before opening the auction and during bidding. Matching emails or phone numbers are checked against earlier manual entries. Auction displays mark same-name players and show their public IDs.
- The organiser can view and save private contacts for the selected player. Set `AUCTION_REGISTRATION_CSV` to the latest private Form Responses export on the API host, and optionally set `AUCTION_IDENTITY_CSV` to the private Player Identities export to match duplicate names by their saved IDs. The local preview can use these CSV exports from the Git-ignored `data/players/` folder.
- Manually entered players join a team's roster when sold. The probable pool on each auction team card multiplies squad size by the average of reported availability and rounds to the nearest player.
- For the public site, deploy the WSGI application `server.auction:application` behind HTTPS with access to the site's current `data/` files. Set `AUCTION_PASSWORD` through the host's secret settings and `AUCTION_DB` to a persistent writable SQLite path. Keep the database available after the auction so the website can display its history.
- For a code update during an auction, wait for a break between lots and back up the live SQLite database using SQLite's backup operation. Update the API checkout and reload the app with the same `AUCTION_DB` and `AUCTION_PASSWORD`. Verify the existing auction phase, recent sales, and team purses before resuming. Player releases use the existing auction state record and require no database migration.
- To leave the site on GitHub Pages, set `AUCTION_ALLOWED_ORIGINS` on the API host to the site's HTTPS origin and set `apiUrl` in `data/auction.json` to the API's full HTTPS address ending in `/api/auction`. If the same WSGI host also serves the site, set `AUCTION_SERVE_SITE=1` and use `/api/auction` for `apiUrl`.
- During bidding, each bid button records the exact next amount for that team. Use **Undo last bid** to correct the current lot, or **Reverse latest sale** between lots to refund the team and return its player to the available pool. Select an unsold player again to start fresh at 10,000 points.
- Between lots, the organiser can release a team's highest-priced auction purchase at the captain's request. If several players share that price, choose any of them. The team receives a full refund and the player returns to the pool at the opening bid. Teams that have released a player are barred from bidding on that player again. If the release would leave too few eligible players to meet the squad minimums, add another eligible player first.

## Make an update in GitHub

1. Open `data/tournament.json` for tournament updates or `data/players.json` for player updates and select the pencil icon to edit. Use a local Git commit if you prefer.
2. Replace existing values or copy an entry from below. Keep double quotes around text and put a comma between entries. Use `null` for an unknown date, time, venue, or net run rate. Keep team and match IDs stable when changing names.
3. In the browser, choose **Commit changes** and enter a short description. Commit to `main` if you have direct access, or commit to a new branch and merge the pull request. Once GitHub Pages is enabled, updates to `main` republish the site.

### Organisers and announcements

Edit `organisers` to change the display names. Keep the organiser list alphabetical by first name. Add entries under `announcements` in the order you want them shown. Links and dates are optional. Use the format `YYYY-MM-DD` for dates, and use `deadline` to highlight the date something is due.

Set `"featured": true` to give an announcement more prominence. The first featured announcement appears beside the next match on Home. Use `date` for the event and `deadline` with an optional `deadlineLabel` for a separate date, such as when the rules will be published.

To link an organiser to an existing public profile, use an entry like `{ "name": "Organiser name", "playerId": "player-11" }`. A plain name links automatically when a unique approved player with that display name has been imported. Home and Organisers only use public player profiles.

The Organisers page shares the Home committee list and shows public photos and CricHeroes links from the current player data. Import approved form updates to keep both pages current.

To add contact links, open `data/tournament.json` and add a `publicContact` object to the organiser’s entry. If the entry is just a name, replace it with an object that has a `name` and `publicContact` field. Use `email` for the public inbox and `whatsapp` for the public WhatsApp number. Store the number as text with its country code, including `+91` for India. Either field can be omitted. Ask each organiser to confirm which details sponsors can see on the public site before copying them from the response sheet.

For a shared committee contact, set `sponsorContact` with any of `email`, `whatsapp`, or an HTTPS sponsor enquiry `formUrl`. The page shows this contact above the committee.

```json
{
  "title": "Auction date announced",
  "text": "The auction details are ready.",
  "date": "2030-01-20",
  "link": { "label": "Read the tournament rules", "url": "rules.html" }
}
```

### Teams and players

Use the [direct Google Forms publishing setup](docs/player-intake-plan.md#automatic-publishing-from-form-responses-1) to add new public registrations and refresh existing profiles automatically. Edit individual players directly for a one-off change.

Rename placeholder teams in `data/tournament.json`. Add or edit each player in `data/players.json`. The Players directory lists all published entries, including players awaiting a team. Teams groups entries by `teamId`. Both pages link to individual profiles, such as `player.html?id=player-01`.

The Players directory shows each player's name, photo, ID, and published availability percentage. Select a player's name to open their profile. The probable pool size is the total listed participants multiplied by the average reported availability, rounded to the nearest player. Keep registration phone numbers and email addresses in the private response sheet.

- Give each player a unique `id` such as `player-01` and keep it when their name or team changes. Set `teamId` to `team-1` through `team-4`, or `null` while the player awaits team assignment.
- Upload a compressed photo or profile screenshot to `images/players/` using **Add file → Upload files** in GitHub. Use its exact path in `image` and describe the image in `alt`. Use photos and screenshots cleared for the public site.
- Role, strengths, playing styles, photo, link, and stats are optional. Paste the player’s shared `https://cricheroes.com/…` link into `cricHeroesUrl`. The `stats` fields `matches`, `runs`, and `wickets` count matches played, runs scored, and wickets taken in the fifth edition. Enter whole numbers when known. Use `null` for pending values and `0` when the recorded count is zero.
- To move an older record from a team’s nested `players` list, copy it into `data/players.json`, give it an `id` and `teamId`, then remove the old entry.

```json
{
  "id": "player-01",
  "name": "Player display name",
  "teamId": "team-1",
  "image": "images/players/player-01.webp",
  "alt": "Portrait of Player display name",
  "role": "All-rounder",
  "proficiency": "Opening batting",
  "battingStyle": "Right-hand bat",
  "bowlingStyle": "Right-arm medium",
  "cricHeroesUrl": null,
  "stats": { "matches": 2, "runs": 40, "wickets": 0 }
}
```

### Fixtures and results

- Find the matching entry by `id` in `matches`. Use `YYYY-MM-DD` for `date` and 24-hour `HH:mm` for `reportingTime` and the match start `time`. Use the top-level `timeZone` for both times, such as `Asia/Kolkata`. Use `tentative` for proposed slots and `scheduled` for fixtures shown as **To be played**. Use `postponed` or `abandoned` when appropriate. Update `mainVenue` and `venueMapUrl` if the main ground changes. The main venue name should match the fixture entries that use it.
- For a fixture at another ground, set its `venue` and add `venueMapUrl` to that match with its Google Maps link.
- When a knockout team is known, set `teamId` on that side, for example `"home": { "teamId": "team-1" }`. The corresponding rules still describe the qualification path.
- To record a result, set the match’s `status` to `completed` and replace `result: null` with an object like the one below. The scorecard is optional. If matches finished out of fixture order, add `completedAt` to each affected match as an ISO timestamp with an offset, for example `"2030-01-20T16:15:00+05:30"`. Home uses completion times when available.

```json
{
  "summary": "Team 1 won by 12 runs.",
  "scorecard": {
    "image": "images/scorecards/match-01.webp",
    "alt": "Scorecard for Team 1 against Team 2"
  }
}
```

### Standings and rules

- Edit the `standings` rows by `teamId`. Enter played, won, lost, points and `nrr` as numbers, for example `0.375` or `-0.125`. Use `null` if net run rate is pending. The order of rows in the data file is the order shown on the site.
- Find the relevant entry in `rules` and update its title or text when the organisers approve a change. Use `"status": "confirmed"` for approved rules and `"status": "pending"` for undecided rules. Keep any existing `id` so links from Schedule and Results keep working. Update fixture or standings entries in the same commit when a rule change affects them.

### Photos and videos

1. Bulk-upload photos to a Google Drive folder or Google Photos album. Set sharing for the intended audience in Google. Copy the share link. For current-edition video, copy a YouTube video or playlist link.
2. Add one entry under `gallery` per folder, album, video or playlist. Use the current `edition` and `matchId` for match media. For previous editions, add photo collections with their edition number and leave out `matchId`. A compressed cover is optional.
3. To add more photos to an existing folder or album, upload them there. The site already links to the collection. To host a small photo set locally, upload to `images/gallery/` and add a `photos` list with `image` and `alt` for each photo.

```json
{
  "title": "Match 1 photo album",
  "edition": 5,
  "matchId": "match-01",
  "url": "https://photos.google.com/share/your-album-link",
  "cover": { "image": "images/gallery/match-01.webp", "alt": "Players on the pitch" }
}
```

### Compress screenshots and covers

Open the image in Squoosh. Choose WebP and preview the result at full size. Use a smaller size or lower quality where the text stays readable, then download the compressed version. Use short, lowercase filenames such as `match-01.webp`. [Squoosh](https://squoosh.app/)

## Publish with GitHub Pages

1. Create a public GitHub repository under the chosen account or organisation, or use an existing one with the appropriate permissions. GitHub Free supports Pages for public repositories. Review what is included before pushing. Public repositories and pages are available to anyone. [Create a repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-new-repository)
2. Push the site to `main`, with `index.html` and `.nojekyll` at the repository root. Include the HTML, `css/`, `js/`, `data/`, `images/`, and `sponsorship/` files. If uploading through the browser, preserve the directory structure and confirm `.nojekyll` appears in the repository. [Create a Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
3. In **Settings → Pages**, select **Deploy from a branch**. Choose `main` and `/(root)`, then select **Save**. [Configure a publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
4. Wait for the Pages deployment to succeed. Open **Visit site** from Pages settings. Check all eight main pages while signed out, including the 14 fixtures, points table, Rules links, and any shared media. If players have been added, open a profile from the Players directory. Later commits to `main` publish through the same workflow. [View the published site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site#viewing-your-published-site)

To push this local repository to a new, empty GitHub repository, copy its HTTPS URL and replace the example URL below. Run `git remote -v` first. If `origin` already exists, confirm it points to the intended repository and skip the first command.

```powershell
git remote add origin https://github.com/OWNER/ppl5.git
git push -u origin main
```

## Known limitations

- Admins enter standings and net run rate manually. Knockout participants are filled in as teams qualify.
- Admins enter player stats manually. The CricHeroes link opens the player’s profile on CricHeroes.
- Text inside screenshots cannot be searched or read by assistive technology. Player names, result summaries, and standings are displayed as text on the site.
- External media follows the sharing settings at the destination. A restricted album may ask viewers to sign in.
