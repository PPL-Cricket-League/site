# Player registration and team assignments

Use a Google Form to collect player details before teams are formed. Link responses to a private Google Sheet. An organiser reviews each submission, then a publishing step copies approved profile fields to `data/players.json`. Team assignments stay in `data/team-players.json`. GitHub Pages serves the JSON files with the site.

## Google Form questions

**Form title** · Pratistha Premiere leaugue · Player registration

**Form description** · Register for the fifth edition. Organisers use your contact details for tournament coordination and keep them private. You can choose whether to share your cricket profile and photo on the public tournament website.

| Question | Input | How it is used |
| --- | --- | --- |
| Display name | Required short answer | Name as the player wants it to appear on the public site. |
| Preferred contact | Required short answer | Ask for one email address or phone number that organisers can use for tournament updates. Admins keep it in the private response sheet. |
| Playing role | Optional dropdown | Batter, bowler, all-rounder, or wicketkeeper. |
| Batting style | Optional dropdown | Right-hand bat or left-hand bat. |
| Bowling style | Optional short answer | For example, right-arm medium or left-arm orthodox. |
| Cricket strengths | Optional short answer | For example, opening batting or death bowling. |
| CricHeroes profile link | Optional short answer | The player's shared profile link. An organiser checks it before publishing. |
| Player photo | Optional file upload | Accept one image. Keep the original in the owner's Google Drive. An organiser reviews the image before clearing a copy for the site. |
| Availability for tentative match dates | Required multiple choice grid | Use one row per match day and the choices **Available**, **Unavailable**, and **Unsure**. The sync can publish these answers for players already listed on the site. |
| Comments or requests for organisers | Optional paragraph | Ask for suggestions, scheduling constraints, or requests the organisers should know about. Keep the comments private. |
| Public profile permission | Required yes or no | “May we publish your display name, cricket details, optional CricHeroes link, and tournament stats on the public tournament website?” Keep submissions marked No in the private sheet. |
| Public photo permission | Required yes or no | “If you supplied a photo, may we publish it on the public tournament website?” A player can register or have a public profile without supplying a photo. |

Collect the display name and cricket details needed for the profile. Team, captaincy, and fifth-edition stats are organiser-managed. A player can register while team selection is pending.

Google Forms file uploads require a Google sign-in and store uploads in the form owner's Drive. If registration needs to be available without Google accounts, leave the upload question out and collect optional photos privately through an organiser. For younger players, have an organiser confirm the appropriate permission before publishing a photo or profile. [Google Forms question types](https://support.google.com/docs/answer/7322334)

## Configure the availability grid

1. Add a **Multiple choice grid** titled **Availability for tentative match dates**. Add the 14 dates below as separate rows. Saturday and Sunday get their own rows so players can tell you when only one day works for them.
2. Name the columns **Available**, **Unavailable**, and **Unsure**. Turn on **Require a response in each row**. Leave any one-response-per-column limit off so players can reuse the same answer. Use this help text, “Check the published schedule for match dates, ground locations and reporting times. Mark each date based on your current plans. You can update your response later.” [Google Forms question types](https://support.google.com/docs/answer/7322334)
3. Add the optional **Comments or requests for organisers** paragraph directly below the grid. Use this prompt, “Share any suggestions, scheduling constraints, or requests for the organisers. Please keep comments brief.”
4. Under **Settings → Responses**, turn on **Allow response editing**. In the confirmation message, ask players to save their **Edit your response** link privately and reuse it when availability changes. Ask them to contact an organiser if they lose the link. Review a snapshot of availability before the auction and check again when fixtures are confirmed. [Google Forms responder settings](https://support.google.com/docs/answer/2839588)

| Weekend | Saturday row | Sunday row |
| --- | --- | --- |
| 1 | Sat 16 Jan 2027 | Sun 17 Jan 2027 |
| 2 | Sat 23 Jan 2027 | Sun 24 Jan 2027 |
| 3 | Sat 30 Jan 2027 | Sun 31 Jan 2027 |
| 4 | Sat 6 Feb 2027 | Sun 7 Feb 2027 |
| 5 | Sat 13 Feb 2027 | Sun 14 Feb 2027 |
| 6 | Sat 20 Feb 2027 | Sun 21 Feb 2027 |
| 7 | Sat 27 Feb 2027 | Sun 28 Feb 2027 |

Record **Unsure** separately in the private Sheet when reviewing counts, so organisers can follow up. If a match date or start time changes after responses come in, update the form and ask affected players to reconfirm their availability. Preview the form on a phone and test one submission and edit before sharing the responder link.

The public profile shows overall availability from the `Availability` column and answers for the current match dates. If a response uses the original weekend checkboxes, the date-by-date display identifies the selected and unselected weekends. Keep scheduling notes and the response sheet private. If you calculate the figure from the date grid, the number marked **Available** divided by 14 gives the share of available dates for a complete response. For example, 10 available dates out of 14 is about 71%.

## Registration IDs and captains

As of 8 December 2026, 33 form responses have used IDs through `player-33`. More submissions are expected over the coming days as the four teams fill. Continue using the IDs assigned by the form, starting with `player-34` if the sequence continues. A registration ID does not indicate that a profile has been approved for publication or assigned to a team.

| Captain | Form ID | Website ID to reconcile |
| --- | --- | --- |
| Ajay Rawat | `player-05` | `player-05` |
| Varun | `player-08` | `player-08` |
| Rahul Chaudhary | Awaiting submission | `player-captain-team-2` until his form ID arrives |
| Shailendra Arya | Awaiting submission | `player-captain-team-3` until his form ID arrives |

Ajay and Varun use their confirmed form IDs. The other two captains have separate website IDs while their submissions are pending, so form IDs can be used for their registered owners. When either captain submits, move the existing captain record to the confirmed form ID before importing that row so team assignments, photos, and stats stay with the captain.

## Review and publish

1. Create the form under the chosen organiser's Google account, add the questions above, and link **Responses** to a Google Sheet. Give Sheet access to the organising admins and leave **View results summary** off. Share the responder link with the player group. Manage Form and Sheet access separately if the admin list changes. [Link responses to Sheets](https://support.google.com/docs/answer/2917686) · [Google Forms responder settings](https://support.google.com/docs/answer/2839588)
2. Keep the linked response tab as the private intake record. Use an **Approved profiles** tab with one row per player cleared for public display. Verify permissions, profile link, any photo, and possible duplicates. Copy the form-assigned ID and use the captain reconciliation above before applying an import. Confirm ambiguous matches with the player before merging entries that have similar names.
3. Prepare a roster update using a method below. Publish the approved display name, cricket fields, profile URL, availability percentage, and local path of any separately approved photo. Keep contact details, comments, permission records, and private Drive links in the admin workflow. The automatic workflow below refreshes overall and day-by-day availability for listed players. GitHub branches and pull requests in the public repository also contain publicly visible data.
4. After team selection, set memberships in `data/team-players.json`. Change membership or captaincy there when the organisers announce an update. A public player profile can exist before an assignment is available.

## Registration announcement on Home

The **Player registration** announcement in `data/tournament.json` contains the **Register for PPL5** link. If the form changes, replace `link.url` with the new responder link. Test with a player's Google account to confirm that they can reach the form and choose a photo. Home uses the announcement link to open Google Forms. [Copy a Google Forms responder link](https://support.google.com/docs/answer/2839588)

## Publishing automation

### Set up the first import

1. In the private response spreadsheet, create a tab called **Approved profiles**. Paste this header row into cell A1. If it lands in one column, use **Data → Split text to columns**.

   ```text
   id	name	approved	role	proficiency	battingStyle	bowlingStyle	cricHeroesUrl
   ```

2. Copy the approved public fields after review. Use the form-assigned IDs and check any clashes with the current captain records. In `approved`, enter `Yes` once the organiser has verified public profile permission. `No`, `Pending`, and blank rows are skipped.
3. Download the approved tab with **File → Download → Comma-separated values (.csv)**. Save it outside the Git repository, such as in Downloads. Only `id`, `name`, and `approved` are required. The importer accepts the `Availability` column and publishes the overall percentage. It rejects other unexpected headers. [Google Sheets export options](https://support.google.com/docs/answer/9331167)

### Fill the cricket fields

| Column | What to enter | Examples |
| --- | --- | --- |
| `proficiency` | A short description of strengths the player reported or confirmed. Use plain text. | `Opening batting`, `Death bowling`, `Wicketkeeping` |
| `battingStyle` | The player's batting hand, with consistent wording. | `Right-hand bat`, `Left-hand bat` |
| `bowlingStyle` | Bowling arm and type, if supplied. | `Right-arm medium`, `Right-arm off-spin`, `Left-arm orthodox` |

Copy the closest matching answer from the form. You can omit the `battingStyle` and `bowlingStyle` columns when the form does not ask for those details. A blank optional cell preserves any value already on the site. Use `role` for a broad position such as `Batter` or `All-rounder`. The importer accepts direct CricHeroes profiles and player share links, including links copied with surrounding share text. It skips ambiguous entries and answers without a valid link.

### Preview and publish each batch

From the project folder in PowerShell, point the [import script](../scripts/import_approved_players.py) at the downloaded file. Adjust the filename to match the actual download.

```powershell
python scripts/import_approved_players.py "$env:USERPROFILE\Downloads\approved-profiles.csv"
```

The preview lists player IDs and fields that would change. Check that each ID belongs to the intended player. Run the same command with `--apply` to write the approved update locally.

```powershell
python scripts/import_approved_players.py "$env:USERPROFILE\Downloads\approved-profiles.csv" --apply
```

The import preserves existing team assignments, captaincy, image paths, alt text, and stats. Blank optional cells preserve existing values. New players appear without a team until assigned. A repeated import with the same values reports no changes. The script leaves profiles that are absent from the export in place. If someone withdraws permission, remove the relevant public entry or photo and its references in a separate reviewed update.

As registrations arrive, review new submissions in batches and import approved profiles when ready. Use the private review sheet to track submissions, availability, and the number of players assigned to each team. Keep pending submissions there until reviewed, and use the same registration ID when a player is later assigned to a team.

Review `data/players.json` and preview Teams and at least one player profile. For the first batch, include the Teams and profile implementation in the same reviewed release if it has yet to reach GitHub. Use a pull request to review the public roster and approved image assets, then merge to `main`. GitHub Pages will publish that branch. [GitHub Pages publishing](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

### Refresh existing profiles from Form Responses

Download the raw **Form Responses** tab as CSV. Keep the file in a private location, or under the repository’s Git-ignored `data/players/` folder. Preview the import before using `--apply`.

```powershell
python scripts/import_approved_players.py "$env:USERPROFILE\Downloads\form-responses.csv" --form-responses
python scripts/import_approved_players.py "$env:USERPROFILE\Downloads\form-responses.csv" --form-responses --apply
```

The raw export has no player ID column. Legacy exports use the original public-display answer. **Yes** permits an update to a uniquely matched player. **No** keeps a matched player as an auction placeholder with their ID and registration status.

For current exports, use `--form-responses --contact-identity` to run the same email and phone matching as the live sync. This mode requires Node.js. If the Apps Script already has saved contact links, pass a private export of its **Private Player Identities** tab via `--identity-csv`. The preview prints only public IDs and the number needing identity review.

For a newer export with the permission column missing or blank, record verified public-display permission in the private **Approved profiles** tab. Export that tab and pass both CSVs to the importer.

```powershell
python scripts/import_approved_players.py "$env:USERPROFILE\Downloads\form-responses.csv" --form-responses --approved-csv "$env:USERPROFILE\Downloads\approved-profiles.csv"
```

Only a uniquely matched `Yes` entry in the approved file supplies approval for a missing or blank answer. It also supplies the ID for a new player. Add `--apply` after reviewing the preview. Unapproved or ambiguous rows stay pending, and an explicit **No** in the form remains in effect. If a player already has an auction placeholder and later opts in, verify the new permission against the organiser’s private ID mapping before replacing their placeholder.

The CSV import accepts the `Availability` percentage, playing role, cricket strengths, and supported CricHeroes profile links. Day-by-day responses use the automatic workflow below. Keep contact details, suggestions, and private photo references in the response sheet.

For committee contacts, ask each organiser which email address and WhatsApp number, if any, sponsors may see on the public Organisers page. Once confirmed, copy only those details into their `publicContact` entry in `data/tournament.json`. A shared public inbox or WhatsApp Business number can be added under `sponsorContact`.

For a player who supplied an upload and allowed public display, place one reviewed copy in `images/players/` named by player ID, such as `player-05.webp`. Use `.webp`, `.jpg`, `.jpeg`, or `.png`. The raw import links that local copy to the profile, so it appears on Players, Teams, and the player’s individual page. Review and publish the local image together with the updated `data/players.json`. The Drive original can stay private. Auction placeholders are excluded from photo imports.

**Photos.** Have an organiser download and review each approved photo from Drive and prepare the local copy described above. Keep the source Drive folder private.

### Automatic publishing from Form Responses 1

The [Apps Script](../scripts/sync_form_responses.gs) reads the private **Form Responses 1** tab and adds or refreshes public profiles in `data/players.json` on `main`. GitHub Pages deploys the update. The form's profile choice controls whether the script adds a new public profile or refreshes cricket details. The script refreshes availability for players who are already listed regardless of form permission values.

1. In Google Forms, add a **Yes / No** multiple-choice question titled **Publish my cricket profile on the public PPL website**. Explain that **Yes** publishes the player’s name, cricket role, proficiency, CricHeroes link and overall availability percentage. Make clear that selecting **No** still allows registration. The script also recognises **Yes** from the original permission column if it remains in a historical export.
2. Keep the response spreadsheet private. Copy its ID from the URL between `/d/` and `/edit`. Sign in to a committee Google account that can read the sheet and start a standalone project at [Google Apps Script](https://script.google.com/home). Paste the contents of the project’s `.gs` file into the script editor and save. Keep the project private to the automation owner.
3. Create a [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new) for the site repository with **Contents: Read and write**. The account and token must be allowed to commit to `main`. In the Apps Script project, open **Project Settings → Script properties**. Add the spreadsheet ID as `PPL_SPREADSHEET_ID` and the token as `PPL_GITHUB_TOKEN`.
4. Run `previewFormResponses` once and authorise access. The execution log reports how many profiles would be added and updated. After checking the counts, run `publishFormResponses`. When there are changes, the publish log gives the GitHub commit SHA. Check for that commit on `main` and verify the Players page after GitHub Pages deploys it. Add a time-driven trigger for `publishFormResponses` every 15 minutes. Use one trigger under the committee account that owns the project. [Apps Script installable triggers](https://developers.google.com/apps-script/guides/triggers/installable) · [GitHub contents API](https://docs.github.com/en/rest/repos/contents?apiversion=2022-11-28#create-or-update-file-contents)

The script matches submissions by email or phone and keeps existing player IDs, team assignments, captain roles, photos and stats. It records the links between contact details and public player IDs in the **Private Player Identities** tab of the response spreadsheet. During the first sync it uses unique profile links and unambiguous names to link older roster entries. A contact conflict is skipped and counted in the preview for organiser review. Distinct contacts can have the same public name and receive separate player IDs. Keep the response spreadsheet and identity tab private. Blank or unsupported cricket fields preserve existing values.

#### Public availability by match date

Use the date grid titled **Availability for tentative match dates**. The script also understands a grid titled **Availability**. Use date rows such as `2027-01-16` or `Sat 16 Jan 2027`. The expected sheet header is `Availability for tentative match dates [Sat 16 Jan 2027]`. If fixtures change, update the relevant form rows and ask affected players to reconfirm. Answers are matched by the exact date they were given for.

The sync uses `Available`, `Unavailable`, and `Unsure` when a player answered for a date directly. For the original **What weeks will you attend?** checkboxes, it moves each printed date to the closest named Saturday or Sunday in 2027. For example, the option labelled 5 February Saturday and 6 February Sunday maps to 6 and 7 February. Profiles show **Yes** or **No** for available or unavailable days and selected or unselected weekends. An explicit day answer takes precedence. Dates without an answer, including the 7 March final, show **T.B.D**. The legacy CSV importer continues to import the overall percentage and preserves previously published date entries.

Copy the updated Apps Script into the existing project and run `previewFormResponses` before the next publish. Reuse the existing script properties and trigger.

## Proposed JSON files

`data/players.json` stores a player once, using an ID that stays the same even if their team or display name changes. The admin adds a local image path when a photo is ready and fills in stats after matches.

```json
[
  {
    "id": "player-example",
    "name": "Example Player",
    "role": "All-rounder",
    "proficiency": "Opening batting",
    "battingStyle": "Right-hand bat",
    "bowlingStyle": "Right-arm medium",
    "image": null,
    "alt": null,
    "cricHeroesUrl": null,
    "stats": { "matches": null, "runs": null, "wickets": null }
  }
]
```

`data/team-players.json` stores edition-five assignments by ID. `data/tournament.json` continues to hold the team names and IDs. A player awaiting selection has no assignment entry. Captaincy belongs to the assignment, while batting and bowling roles belong to the profile.

```json
[
  { "playerId": "player-example", "teamId": "team-1", "isCaptain": true }
]
```

The site joins each assignment to one player and one team. Validate that every assignment references an existing ID and that a player has at most one assignment in this edition. In the public roster, show published players awaiting assignment in their own group. Use profile URLs such as `player.html?id=player-example`.

## Migration and implementation

1. Reconcile the current captain records with the form IDs before importing. When the separate mapping is implemented, move each team ID and captain assignment into `data/team-players.json` under the reconciled ID. Keep a player's cricket role blank until it is supplied if the existing role only says Captain.
2. Update the shared roster loader so Teams and individual profiles join players and assignments at load time. Deploy the loader and both files together. Verify the four captains, an unassigned player, and direct links to existing player profiles.
3. Link the form to a private Sheet and use the automatic publishing setup above. The CSV importer remains available for one-off roster maintenance.

The local importer and Apps Script are available. The separate team mapping is proposed. The current roster reads assignments from `data/players.json`.
