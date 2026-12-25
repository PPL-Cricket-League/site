import { element, safeLocalImage, teamName } from "./site.js";

export function teamLabel(teams, participant) {
  const label = element("span", { className: "team-label" });
  const team = teams.find(({ id }) => id === participant?.teamId);
  const src = safeLocalImage(team?.image);
  if (src) {
    const icon = element("img", {
      className: "team-icon",
      attrs: { src, alt: "", width: 28, height: 28, loading: "lazy", decoding: "async" },
    });
    icon.addEventListener("error", () => icon.remove(), { once: true });
    label.append(icon);
  }
  label.append(element("span", { text: teamName(teams, participant) }));
  return label;
}

export function matchupLabel(teams, match) {
  const label = element("span");
  label.append(teamLabel(teams, match.home), " vs ", teamLabel(teams, match.away));
  return label;
}
