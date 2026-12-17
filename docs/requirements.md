# Pratistha Premiere leaugue website requirements

Build a free public website for the fifth edition of Pratistha Premiere leaugue. About 60–70 viewers and players will use it on phone and desktop browsers to follow announcements, find the tournament rules, and check fixtures and results. Two to three admins will maintain it through GitHub’s browser interface or Git commits.

## Launch and ongoing updates

- Launch as soon as possible during tournament preparation. Home shows the current stage and public organiser display names from launch. Admins can post confirmed auction, team formation, and other tournament announcements on Home as they become available.
- Include Rules at launch. Publish the confirmed tournament format and mark any outstanding rules, such as points and tie-breakers, as pending. Organisers can publish those decisions as they are finalised.
- Mark proposed fixture dates, times, and grounds as tentative. Home can show the next tentative fixture with its status. Use TBD for details that are still unknown and show a separate message while results are pending.
- As play begins, Home shows the next scheduled match and the latest completed result from the same data used by the Schedule and Results pages. Admins can update the tournament stage throughout the edition.

## Tournament format

| Stage | Matches | Teams |
| --- | ---: | --- |
| League | 12 | Four teams. Each pair plays twice. |
| Semifinal | 1 | League rank 2 vs. rank 3 |
| Final | 1 | League rank 1 vs. semifinal winner |
| **Total** | **14** | |

The team ranked fourth is eliminated after the league stage.

This format applies throughout the fifth edition. The Rules page explains the league and knockout progression, and the Schedule uses the same rounds and qualification paths as knockout teams are confirmed.

## Pages

| Page | Requirements |
| --- | --- |
| Home | Show the tournament name and banner, stage, organisers, announcements, next match, latest result, and a direct link to the points table. |
| Organisers | Show every committee member with available approved photos, public player and CricHeroes links, and email and WhatsApp links approved for public display. Provide a stable URL for sponsors and display shared committee contacts when provided. |
| Teams and Players | Show one section per team, using placeholders until names are announced. Show players awaiting team assignment when applicable. Each player card has a name that links to the player’s profile and an optional photo or CricHeroes screenshot with alt text. Publish any approved eligibility rules on Rules. |
| Players directory | Show participant counts, average reported availability, and counts by cricketing role and strength above the player directory. List each player's name, profile link, photo, ID, role, strength, and availability percentage. Keep private registration contacts in the response sheet. |
| Player profile | Use one reusable page reached from Teams or Players. Show the name, team or pending assignment, and any available photo, role, strengths, batting and bowling styles, fifth-edition stats, and CricHeroes profile link. Show overall availability and current match dates, with individual responses from recognised date columns for listed players. Display a helpful message for missing or unknown player IDs. |
| Schedule | List all 14 fixtures with date, time, venue, teams, status, and a result summary for completed matches. Keep unannounced details and undecided knockout participants as TBD. Link to Rules for the knockout qualification and progression. |
| Results and Points Table | Show a text result card for each completed match. An optional scorecard screenshot opens at full size. Show team, played, won, lost, points, and net run rate in an accessible HTML table. Link to Rules for points and tie-breakers. |
| Rules | Make the edition’s official rules easy to find from the main navigation. Publish them as readable HTML using the scope and update workflow below. |
| Gallery | Group current-edition media by match and past-edition photos by edition. Past editions have photos or photo album links only. See the gallery workflow below. |

## Rules and fixed tournament conditions

| Topic | What Rules shows |
| --- | --- |
| Tournament structure | Four teams, two league meetings per pair, and 14 matches across the league, semifinal, and final. |
| Knockout qualification | Which league positions enter each knockout round and how winners and losers advance, as defined in the tournament format above. |
| Scoring and ranking | Points for wins, losses, ties, and no-results, plus the order of tie-breakers, once organisers confirm them. See [Open decisions](open-decisions.md#inputs-as-the-edition-progresses). |
| Playing and eligibility conditions | Other conditions that organisers confirm for this edition, including any match or player eligibility rules they want to publish. |

Label decisions that are still open as pending. Keep routine changes such as fixture dates, venues, and results on their respective pages. If an announcement introduces a rule or changes one, Home can announce the decision and link to the current wording on Rules.

## GitHub updates and tournament data

- Use `data/tournament.json` for tournament details, stage, organisers, announcements, teams, schedule, results, standings, rules, and gallery entries. Use stable match IDs to connect fixtures, results, scorecards, and current-edition media.
- Keep the 60-plus player records in `data/players.json`, with one entry per player and a unique, stable ID. Assign or move a player by changing their team ID. Admins enter fifth-edition player stats manually and may add a CricHeroes link for more details.
- Enter each result once. Home, Schedule, and Results read the same data. Admins enter standings, including net run rate, by hand. Render the schedule, summaries, and standings as readable HTML text.
- Admins edit rules as text in `data/tournament.json` after organisers confirm them. When the change affects fixtures or standings, update the affected entries in the same commit so Rules, Schedule, and Results agree. Admins continue to enter standings manually.
- Admins can edit the data file and drag compressed player screenshots, scorecards, or covers into GitHub in the browser. Git commits support the same workflow. Put editing instructions and copyable examples in the README because standard JSON does not support comments.

## Gallery workflow

1. Bulk-upload photos to a Google Drive folder or Google Photos album. For current-edition video, use a YouTube video or playlist link.
2. Add one entry per collection or video in `data/tournament.json`. Include a title, edition, destination URL, and a match ID when relevant. Optionally upload one compressed local cover. A past-edition photo collection needs only its edition label for grouping.
3. Add more photos directly to an existing linked folder or album. The existing gallery entry continues to work without further GitHub edits.

The site loads the link cards and optional covers. The full collection or video opens when a visitor follows the link. Google Drive, Google Photos, and YouTube control access to their content. Small local photo sets can be lazy-loaded and opened at full size. See [Media hosting options](open-decisions.md#media-hosting-options).

## Technical constraints

- Use plain HTML, CSS, and minimal vanilla JavaScript. The site is fully static and uses no build step, Node.js, framework, backend, database, login, or server-side code.
- Prefer GitHub Pages on a free tier, with Cloudflare Pages as the fallback if it meets the same budget and access requirements.
- Use one responsive site with the same URLs and content on phones and desktops. Start with a narrow-screen layout, then use wider screens for side-by-side cards and more space for tables. Use semantic HTML, sufficient contrast, and links usable by touch and keyboard.
- Agree on scope changes before adding features.

## Proposed site structure

```text
index.html
teams.html
players.html
organisers.html
player.html
schedule.html
results.html
rules.html
gallery.html
css/
js/
data/tournament.json
data/players.json
images/
  players/
  scorecards/
  gallery/
README.md
```

## Deliverables and acceptance

- Deliver a working placeholder site that renders on a static host, with eight main pages, a reusable player profile, four teams, and 14 fixtures. Test the early-launch state with the stage and organisers visible, while team names and fixture details are pending.
- At launch, verify that Rules is reachable from the navigation, Schedule, and Results. Check that the confirmed 14-match format and knockout paths match Schedule, and that unconfirmed points and tie-breakers are labelled pending. Test updating an approved rule through the data file.
- With sample data, check next-match and latest-result display, a completed match with a scorecard, a current-match album, a past-edition album, and a YouTube link. Check galleries with and without covers, missing optional media, an empty results list, and no upcoming match. Verify real links using the intended sharing settings before publication.
- Check the eight main pages and player profile at phone and desktop widths. Verify touch and keyboard navigation, access to every standings and directory column on a narrow screen, and the ability to open screenshots at full size. Check a directory with over 60 sample players, a profile with and without optional details, and an unknown player ID.
- A beginner-friendly README explains how to update the current stage, organisers, announcements, and approved rules, add a player, record a result, update standings, bulk-upload photos to a shared folder or album, add a gallery link or cover in GitHub, compress local images with Squoosh, and deploy to GitHub Pages step by step.
- The README lists known limitations, including manual standings, screenshot text unavailable to search and assistive technology, and external media access depending on the destination's sharing settings. Visible names and match summaries provide the corresponding text where required.
