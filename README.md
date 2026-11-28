# Pratistha Premiere leaugue

The fifth-edition site has six pages and one editable data file. It runs on a static host with plain HTML, CSS and JavaScript. The launch content uses **Tournament preparation**, **Organizing committee**, four placeholder teams, and 14 fixtures whose dates and venues are pending.

## Preview locally

From this folder, run the following in PowerShell with Python installed. Open `http://127.0.0.1:8000/` in a browser. Press `Ctrl+C` in PowerShell to stop the preview.

```powershell
python -m http.server 8000 --bind 127.0.0.1
```

Use the preview URL so the pages can request `data/tournament.json` over HTTP.

## Make an update in GitHub

1. Open `data/tournament.json` and select the pencil icon to edit. Use a local Git commit if you prefer.
2. Replace existing values or copy an entry from below. Keep double quotes around text and put a comma between entries. Use `null` for an unknown date, time, venue, or net run rate. Keep team and match IDs stable when changing names.
3. In the browser, choose **Commit changes** and enter a short description. Commit to `main` if you have direct access, or commit to a new branch and merge the pull request. Once GitHub Pages is enabled, updates to `main` republish the site.

### Stage, organisers and announcements

Edit `stage` to update Home and `organisers` to change the display names. Add entries under `announcements` in the order you want them shown. Links and dates are optional. Use the format `YYYY-MM-DD` for dates.

```json
{
  "title": "Auction date announced",
  "text": "The auction details are ready.",
  "date": "2030-01-20",
  "link": { "label": "Read the tournament rules", "url": "rules.html" }
}
```

### Teams and players

Replace a placeholder team’s `name` when it is announced. Upload a compressed profile screenshot to `images/players/` using **Add file → Upload files** in GitHub, then add an entry to the team’s `players` list. Use the exact image filename, including capitalisation. Describe any important visual context in `alt` and enter the player’s name as text.

```json
{
  "name": "Player display name",
  "image": "images/players/player-profile.webp",
  "alt": "CricHeroes profile for Player display name"
}
```

### Fixtures and results

- Find the matching entry by `id` in `matches`. Use `YYYY-MM-DD` for `date`, `HH:mm` in 24-hour time for `time`, and set the top-level `timeZone` to the agreed IANA time zone, such as `Asia/Kolkata`. Change `status` to `scheduled` once the match is scheduled. Use `postponed` or `abandoned` when appropriate.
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
2. Push the site to `main`, with `index.html` and `.nojekyll` at the repository root. Include the HTML, `css/`, `js/`, `data/`, and `images/` files. If uploading through the browser, preserve the directory structure and confirm `.nojekyll` appears in the repository. [Create a Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
3. In **Settings → Pages**, select **Deploy from a branch**. Choose `main` and `/(root)`, then select **Save**. [Configure a publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
4. Wait for the Pages deployment to succeed. Open **Visit site** from Pages settings. Check all six pages while signed out, including the 14 fixtures, points table, Rules links, and any shared media. Later commits to `main` publish through the same workflow. [View the published site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site#viewing-your-published-site)

To push this local repository to a new, empty GitHub repository, copy its HTTPS URL and replace the example URL below. Run `git remote -v` first. If `origin` already exists, confirm it points to the intended repository and skip the first command.

```powershell
git remote add origin https://github.com/OWNER/ppl5.git
git push -u origin main
```

## Known limitations

- Admins enter standings and net run rate manually. Knockout participants are filled in as teams qualify.
- Text inside screenshots cannot be searched or read by assistive technology. Player names, result summaries, and standings are displayed as text on the site.
- External media follows the sharing settings at the destination. A restricted album may ask viewers to sign in.
