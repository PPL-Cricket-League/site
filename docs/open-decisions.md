# Pratistha Premiere leaugue decisions and dependencies

The fifth edition will have four teams, 14 matches, approximately 60–70 viewers and players, and two to three site admins. The public site should launch as soon as possible during tournament preparation. The [requirements](requirements.md) capture the agreed format, launch scope, and update workflow.

## Publishing and launch content

- Home lists the organising committee and shows the draft stage label **Tournament preparation**. Publish the first auction or team announcement when it is ready. A banner image is optional.
- The site is live on GitHub Pages from the `PPL-Cricket-League/site` repository. Give the other admins permission to update content. Confirm the fallback hosting arrangement if GitHub Pages is unavailable for the intended setup.

## Inputs as the edition progresses

| Topic | Details to supply | Handling until ready |
| --- | --- | --- |
| Team formation | Four official team names, player rosters, and CricHeroes profile screenshots. | Show four team placeholders. |
| Registration and captain IDs | 33 responses as of 8 December 2026. More submissions are expected as the four teams fill. Ajay Rawat and Varun have confirmed form IDs. Two captains still need to submit. | Review new submissions in batches and [reconcile captain IDs before importing](player-intake-plan.md#registration-ids-and-captains). |
| Fixtures | Confirm dates, ground booking, and team assignments. | The two opening matches start at 7:30 AM IST on 16 January 2027, one on each HowZzatt ground. Reporting is at 7:00 AM IST. Later fixtures start at 7:15 AM IST on Ground 2. The final is on 7 March 2027. See the [schedule](../schedule.html) for the full draft. |
| Standings and results | Points for wins, losses, ties, and no-results. Confirm tie-breakers and whether the site should sort the standings. Supply result summaries and optional scorecard screenshots as matches finish. | Enter standings and net run rate manually. Preserve the entered order until a ranking rule is agreed. |
| Photos and video | Shared folder or album links for previous editions and current matches, optional covers, and any current-edition YouTube links. | Add older photo collections by edition. Confirm the sharing settings for each destination before adding the link. |

## Media hosting options

- **Shared links.** Keep the site's data, compressed screenshots, and optional covers in GitHub. GitHub Pages can publish the repository's static files, and admins can upload and commit files in a browser. Link cards keep the gallery lightweight because the external media loads after visitors follow the link. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), [GitHub browser uploads](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository).
- **Optional covers add one upload per collection.** A small local image makes the card recognizable and loads independently of the photo service. Drive API thumbnail URLs expire within hours and Google documents browser restrictions on their direct use. Presigned URLs, such as Amazon S3's, expire too and would need renewal. Both options add maintenance for a link that should stay useful across tournament editions. [Drive file metadata](https://developers.google.com/workspace/drive/api/reference/rest/v3/files), [Amazon S3 presigned URLs](https://docs.aws.amazon.com/AmazonS3/latest/userguide/using-presigned-url.html).
- **Sharing follows the destination's settings.** GitHub Free publishes Pages from a public repository. Links committed there should be treated as public. Drive's “Anyone with the link,” Google Photos link sharing, and YouTube unlisted links can all be forwarded. A restricted link can still appear on the site, with access controlled at the destination. [GitHub Pages availability](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages), [Google Drive sharing](https://support.google.com/drive/answer/7166529), [Google Photos sharing](https://support.google.com/photos/answer/9789702), [YouTube visibility](https://support.google.com/youtube/answer/157177).

## Phone and desktop layout

Mobile-first and desktop-first describe which screen width gets the base CSS. Both can serve phone and desktop browsers from the same pages. Mobile-first suits this site's simple navigation and cards. Use a single column on narrow screens and add columns when there is room. Desktop-first starts wide and requires rules to fit the same content into narrow spaces. [MDN responsive design](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout/Responsive_Design).

The main extra work is testing both screen widths and handling content that needs space. Keep all points-table columns available, allowing horizontal scrolling inside the table area if needed. Make screenshots easy to open at full size. Separate phone and desktop pages would duplicate markup and require two sets of layout and navigation checks.
