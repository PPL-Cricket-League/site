import { element, loadTournament } from "./site.js";

const rulesContent = document.querySelector("#rules-content");

function ruleSection(title, rules) {
  const section = element("section", { className: "section" });
  const list = element("ul", { className: "card-grid", attrs: { role: "list" } });

  for (const rule of rules) {
    const card = element("li", { className: "card" });
    if (rule.id) card.id = rule.id;
    card.append(element("h3", { text: rule.title }));
    for (const paragraph of (rule.text || "").split(/\r?\n\s*\r?\n/)) {
      if (paragraph.trim()) card.append(element("p", { text: paragraph }));
    }
    list.append(card);
  }

  section.append(element("h2", { text: title }), list);
  return section;
}

try {
  const { rules } = await loadTournament();
  const confirmed = rules.filter(({ status }) => status === "confirmed");
  const pending = rules.filter(({ status }) => status === "pending");

  rulesContent.replaceChildren();
  if (confirmed.length) rulesContent.append(ruleSection("Confirmed rules", confirmed));
  if (pending.length) rulesContent.append(ruleSection("Pending decisions", pending));
  if (!rules.length) {
    rulesContent.append(element("p", { className: "empty-state", text: "Rules will appear when announced." }));
  }
  document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
} catch (error) {
  console.error(error);
  rulesContent.replaceChildren(element("p", {
    className: "empty-state",
    text: "The tournament rules could not load. Refresh the page to try again.",
    attrs: { role: "status" },
  }));
}
