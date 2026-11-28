# Pratistha Premiere leaugue implementation and launch plan

Build the six-page site for the fifth edition during tournament preparation. The site is published on GitHub Pages. Use the [requirements](requirements.md) for scope and the [open decisions](open-decisions.md) for organiser input. Follow the GitHub Pages steps for deployment and verification.

## Agent assignments and dependencies

| Owner | Work | Handoff |
| --- | --- | --- |
| Lead agent | Agree on file ownership, define `data/tournament.json`, and create the four placeholder teams and 14 fixture entries. Record stable team and match IDs, knockout qualification paths, how optional fields are represented, and how dates and results are ordered. | Give both implementation agents the data shape, sample records, and agreed navigation and styling conventions before parallel page work starts. |
| Site shell and media agent | Build shared navigation, CSS, the common data loader, Home, Teams and Players, and Gallery. Own the banner and placeholder media. Render the launch stage, organisers and announcements, and galleries grouped by current match or past edition. | Provide three working pages, shared assets, and checks for missing media, empty sections, and external links. |
| Fixtures and rules agent | Build Schedule, Results and Points Table, and Rules with page-specific scripts. Use the shared data and styles. Render team and fixture placeholders, text results, accessible standings, and confirmed versus pending rules. Link Schedule and Results to Rules. | Provide three working pages. Verify the 12 league fixtures and all four playoff fixtures against the requirements. |
| Lead agent for integration and release | Integrate the pages, run acceptance checks, write the maintainer README, and coordinate repository access, Pages setup, and the live smoke test. | Deliver the release commit, repository URL, live Pages URL, verification results, and any content still pending. |

After agreeing on the data shape, the two implementation agents can work in parallel. Each owns distinct page files and page-specific scripts. The lead merges changes to the shared data file, and the site shell agent owns changes to shared CSS and navigation conventions. Page agents should flag shared-file changes before editing them. Use separate branches or worktrees if the environment supports them. If working in one checkout, assign files before editing and have the lead review the combined diff.

## Implementation sequence

1. **Set up the local project.** Check for an existing repository before initialising Git with `main`. Preserve the project documents. Follow the proposed root layout in the requirements, with `.nojekyll` for Pages and `docs/` for project documents. Work locally while the GitHub owner and repository name are being confirmed.
2. **Define the data.** Use one hand-editable JSON file. Include the current stage, organiser display names, announcements, rules, teams and players, fixtures, manual standings, and gallery entries. Link results and media to stable fixture IDs. Represent missing dates, times, venues, players, and knockout teams explicitly. Use the confirmed format and leave unconfirmed scoring and tie-break rules pending. Agree how the next match and latest result are selected before building Home.
3. **Build the six pages.** Use semantic HTML, shared responsive CSS, and minimal vanilla JavaScript. Use repository-relative URLs for navigation, assets, and JSON so the site works under the GitHub Pages repository path. Use compressed local images for screenshots and optional covers. For bulk media, link to Google Drive or Google Photos and use YouTube links for current-edition videos. Past editions contain photo collections only. Media access follows the destination service’s sharing settings.
4. **Prepare launch content and the README.** Use the draft stage label **Tournament preparation** unless a more specific label is supplied. Add approved public organiser display names and any ready announcements. Leave fixture details and team names TBD. Use simulated results and gallery links for local checks, then restore the early-launch data before publishing. The README should walk admins through editing announcements and rules, adding players and results, maintaining standings, compressing images with Squoosh, bulk-uploading media, and adding an album link. Include copyable JSON examples, deployment steps, and known limitations.

## GitHub repository and Pages setup

1. Once the owner and name are confirmed, use an existing suitable repository or create a public one under the organiser’s account or organisation. `ppl5` is the suggested repository name. For a new remote repository, leave it empty when the local project already has its first commit. For an existing remote with history, inspect it and integrate the changes without overwriting that history. [Create a GitHub repository](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-new-repository).
2. Assign the two or three maintainers their needed repository permissions. At least one person with permission to configure Pages should be available. Review what the public repository will contain before pushing, including documentation, links, and screenshots. Keep credentials and private material out of the public repository. GitHub Free supports Pages from public repositories. [GitHub Pages availability and permissions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
3. Push the reviewed site to `main`. Keep `index.html` and an empty `.nojekyll` at the repository root. In **Settings → Pages**, select **Deploy from a branch**, then `main` and `/(root)`, and save. GitHub handles the deployment through its Pages workflow. [Creating a Pages site](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) · [Selecting a publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).
4. Monitor the deployment run and open the URL shown in Pages settings when it succeeds. Check the live site while signed out. If deployment fails, inspect the workflow result and check that the source branch, folder, and entry file match. Fix the issue and verify the next run. For a faulty release, revert the relevant commit and confirm Pages publishes the corrected version. [Pages deployment and troubleshooting](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#troubleshooting-publishing-from-a-branch).

## Release checks

- Preview the site over a local static HTTP server. Open all six pages at phone and desktop widths. Check keyboard and touch navigation, links, image alt text, contrast, and readability of the standings and screenshots.
- Verify four teams and exactly 14 fixtures. Check Rules against the Schedule. Confirm unannounced fixture details and knockout teams show TBD, and unconfirmed points and tie-break rules show as pending.
- Test both launch and in-season states. Check Home with no scheduled match or result, then use sample data to verify that the correct next match and latest result appear. Check that one result entry appears consistently on Home, Schedule, and Results.
- Test the current-match album, past-edition photo collection, optional cover, and YouTube link. On the public release, verify each real link behaves according to its intended sharing settings. Check that the Pages URL serves the JSON and assets and that direct links to each page work.
- Walk through a JSON change using the README. Confirm the rendered update and the expected GitHub-to-Pages workflow. Record the deployed commit and share the live URL with the organisers.

## Inputs that can arrive later

Home uses **Organizing committee** as the public organiser label. The GitHub repository is `PPL-Cricket-League/site`. Team names, the match start date, venues, time zone, standings rules, and real media links can be filled in when ready. If GitHub Pages becomes unavailable, verify that the fallback still meets the same hosting and access needs.

## Implementation status

Three subagents implemented Home and Teams with the shared site shell, Schedule and Results with Rules, and Gallery. The lead integrated the tournament data, banner, and README. Chrome checks passed on all six pages at 320, 390, and 1366 pixels, including keyboard skip navigation, updated rules, and in-season results and media with sample data. The site publishes from `main` to GitHub Pages.
