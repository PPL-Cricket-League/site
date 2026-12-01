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
| Availability for tentative match dates | Required multiple choice grid | Use one row per match day and the choices **Available**, **Unavailable**, and **Unsure**. Keep answers in the private response sheet. |
| Comments or requests for organisers | Optional paragraph | Ask for suggestions, scheduling constraints, or requests the organisers should know about. Keep the comments private. |
| Public profile permission | Required yes or no | “May we publish your display name, cricket details, optional CricHeroes link, and tournament stats on the public tournament website?” Keep submissions marked No in the private sheet. |
| Public photo permission | Required yes or no | “If you supplied a photo, may we publish it on the public tournament website?” A player can register or have a public profile without supplying a photo. |

Collect the display name and cricket details needed for the profile. Team, captaincy, and fifth-edition stats are organiser-managed. A player can register while team selection is pending.

Google Forms file uploads require a Google sign-in and store uploads in the form owner's Drive. If registration needs to be available without Google accounts, leave the upload question out and collect optional photos privately through an organiser. For younger players, have an organiser confirm the appropriate permission before publishing a photo or profile. [Google Forms question types](https://support.google.com/docs/answer/7322334)

## Configure the availability grid

1. Add a **Multiple choice grid** titled **Availability for tentative match dates**. Add the 14 dates below as separate rows. Saturday and Sunday get their own rows so players can tell you when only one day works for them.
2. Name the columns **Available**, **Unavailable**, and **Unsure**. Turn on **Require a response in each row**. Leave any one-response-per-column limit off so players can reuse the same answer. Use this help text, “Matches are tentatively at 10:00 AM IST at HowZzatt Sports Cricket Ground -2. Mark each date based on your current plans. You can update your response later.” [Google Forms question types](https://support.google.com/docs/answer/7322334)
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

Record **Unsure** separately in the private Sheet when reviewing counts, so organisers can follow up. If a match moves to a date the form never asked about, ask affected players to reconfirm that date. Preview the form on a phone and test one submission and edit before sharing the responder link.

## Review and publish

1. Create the form under the chosen organiser's Google account, add the questions above, and link **Responses** to a Google Sheet. Give Sheet access to the organising admins and leave **View results summary** off. Share the responder link with the player group. Manage Form and Sheet access separately if the admin list changes. [Link responses to Sheets](https://support.google.com/docs/answer/2917686) · [Google Forms responder settings](https://support.google.com/docs/answer/2839588)
2. Keep the linked response tab as the private intake record. Use an **Approved profiles** tab with one row per player cleared for public display. An admin checks the permissions, link, any submitted photo, and possible duplicates before assigning a stable ID such as `player-005`. For existing players, keep IDs such as `player-01`. Confirm ambiguous matches with the player before merging entries that have similar names.
3. Prepare a roster update using the publishing method below. Publish only the approved display name, cricket fields, profile URL, and the site path of any separately approved photo. Keep contact details, availability, comments, permission records, and private Drive links in the admin workflow. GitHub branches and pull requests in the public repository also contain publicly visible data.
4. After team selection, set memberships in `data/team-players.json`. Change membership or captaincy there when the organisers announce an update. A public player profile can exist before an assignment is available.

## Registration announcement on Home

The **Player registration** announcement in `data/tournament.json` contains the **Register for PPL5** link. If the form changes, replace `link.url` with the new responder link. Test with a player's Google account to confirm that they can reach the form and choose a photo. Home uses the announcement link to open Google Forms. [Copy a Google Forms responder link](https://support.google.com/docs/answer/2839588)

## Publishing automation

### Set up the first import

1. In the private response spreadsheet, create a tab called **Approved profiles**. Paste this header row into cell A1. If it lands in one column, use **Data → Split text to columns**.

   ```text
   id	name	approved	role	proficiency	battingStyle	bowlingStyle	cricHeroesUrl
   ```

2. Copy the public profile fields into that tab after review. Use the existing `player-01` through `player-04` IDs for the four current captains. Assign a new ID such as `player-005` for a new player. In `approved`, enter `Yes` once the organiser has verified public profile permission. `No`, `Pending`, and blank rows are skipped.
3. Select **Approved profiles** and download it with **File → Download → Comma-separated values (.csv)**. Save it outside the Git repository, such as in Downloads. Use only this tab for the import. The script rejects columns outside the public list. Keep any rows containing private contact details, availability, or comments on the response tab. [Google Sheets export options](https://support.google.com/docs/answer/9331167)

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

Review `data/players.json` and preview Teams and at least one player profile. For the first batch, include the Teams and profile implementation in the same reviewed release if it has yet to reach GitHub. Use a pull request to review the public roster and approved image assets, then merge to `main`. GitHub Pages will publish that branch. [GitHub Pages publishing](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

**Photos.** Start by having an organiser crop and compress the approved photo and upload it under `images/players/`. The JSON uses that local path. A later version can copy approved image files during roster preparation. Keep the source Drive folder private.

### Optional Google Sheets automation

Once the review process has been tested, an Apps Script can add a **Prepare roster update** action in Sheets. It can use the GitHub API to open or update a pull request from the same approved fields. Keep the GitHub credential with the automation owner, and continue to review the resulting pull request before merging. [Apps Script URL Fetch](https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app) · [GitHub pull request API](https://docs.github.com/en/rest/pulls/pulls#create-a-pull-request)

Test with a few sample responses before opening intake to the full roster. Include a duplicate submission, a player without a team, a private submission, a player with profile permission and without photo permission, and a repeat export after stats have been entered. Inspect the proposed GitHub change for contact details and private links before publishing the first batch.

Tally is an alternative if the committee prefers a different form tool. Its webhook can send submissions to a separate intake service. The same private review and approved-only publishing flow can be used. [Tally webhooks](https://tally.so/help/webhooks)

## Proposed JSON files

`data/players.json` stores a player once, using an ID that stays the same even if their team or display name changes. The admin adds a local image path when a photo is ready and fills in stats after matches.

```json
[
  {
    "id": "player-01",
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
  { "playerId": "player-01", "teamId": "team-1", "isCaptain": true }
]
```

The site joins each assignment to one player and one team. Validate that every assignment references an existing ID and that a player has at most one assignment in this edition. In the public roster, show published players awaiting assignment in their own group. Continue using URLs such as `player.html?id=player-01`.

## Migration and implementation

1. Move the existing team IDs and captain assignments for the four current records into `data/team-players.json`, retaining their player IDs. Keep a player's cricket role blank until it is supplied if the existing role only says Captain.
2. Update the shared roster loader so Teams and individual profiles join players and assignments at load time. Deploy the loader and both files together. Verify the four captains, an unassigned player, and direct links to existing player profiles.
3. Link the Form to a private Sheet, confirm who will review entries, and test the CSV import with a sample batch. Add Google Sheets to pull request automation if organisers want to remove the CSV download and import step.

The local roster importer is available. The Google Sheets automation and separate team mapping are proposed. The current roster continues to read assignments from `data/players.json`.
