import { element, loadTournament, matchTitle, safeLocalImage } from "./site.js";

function collectionLink(value) {
  if (!value) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;

    const host = url.hostname;
    const youtube = host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com");
    return { url: url.href, youtube };
  } catch {
    return null;
  }
}

function galleryImage(path, alt) {
  return element("img", {
    className: "gallery-image",
    attrs: { src: path, alt, loading: "lazy", decoding: "async" }
  });
}

function collectionCard(entry, link) {
  const card = element("li", { className: "card gallery-card" });
  const cover = safeLocalImage(entry.cover?.image);
  if (cover) {
    const image = galleryImage(cover, entry.cover.alt ?? "");
    image.addEventListener("error", () => image.remove(), { once: true });
    card.append(image);
  }

  const body = element("div", { className: "gallery-card-body" });
  const title = element("h4", { text: entry.title });
  const actionText = link.youtube ? "Watch on YouTube" : "Open album";
  const action = element("a", {
    className: "text-link",
    text: actionText,
    attrs: { href: link.url, "aria-label": `${actionText} — ${entry.title}` }
  });
  body.append(title, action);
  card.append(body);
  return card;
}

function photoCard(photo, title) {
  const path = safeLocalImage(photo.image);
  if (!path) return null;

  const card = element("li", { className: "card gallery-card" });
  const link = element("a", { className: "gallery-photo-link", attrs: { href: path } });
  const action = element("span", { className: "gallery-photo-action", text: "Open full-size photo" });
  link.append(galleryImage(path, photo.alt || title), action);
  card.append(link);
  return card;
}

function groupCards(entries, allowVideo) {
  const cards = [];
  for (const entry of entries) {
    const link = collectionLink(entry.url);
    if (link && (allowVideo || !link.youtube)) cards.push(collectionCard(entry, link));

    for (const photo of entry.photos ?? []) {
      const card = photoCard(photo, entry.title);
      if (card) cards.push(card);
    }
  }
  return cards;
}

function renderGroup(container, title, entries, allowVideo) {
  const cards = groupCards(entries, allowVideo);
  if (!cards.length) return;

  const group = element("div", { className: "gallery-group" });
  const list = element("ul", { className: "card-grid gallery-card-grid", attrs: { role: "list" } });
  list.append(...cards);
  group.append(element("h3", { text: title }), list);
  container.append(group);
}

function renderCurrent(container, entries, data) {
  const knownMatches = new Set(data.matches.map(match => match.id));

  data.matches.forEach((match, index) => {
    const matchEntries = entries.filter(entry => entry.matchId === match.id);
    const label = match.round === "League" ? `Match ${index + 1}` : match.round;
    const title = `${label} · ${matchTitle(data.teams, match)}`;
    renderGroup(container, title, matchEntries, true);
  });

  const otherEntries = entries.filter(entry => !knownMatches.has(entry.matchId));
  renderGroup(container, "Tournament media", otherEntries, true);
}

function renderPast(container, entries) {
  const editions = [...new Set(entries.map(entry => entry.edition))].sort((a, b) => b - a);
  for (const edition of editions) {
    renderGroup(container, `Edition ${edition}`, entries.filter(entry => entry.edition === edition), false);
  }
}

function showEmptyState(container, text) {
  if (!container.children.length) container.append(element("p", { className: "empty-state", text }));
}

const currentGallery = document.querySelector("#current-gallery");
const pastGallery = document.querySelector("#past-gallery");
currentGallery.setAttribute("aria-busy", "true");
pastGallery.setAttribute("aria-busy", "true");

try {
  const data = await loadTournament();
  const entries = data.gallery ?? [];
  renderCurrent(currentGallery, entries.filter(entry => entry.edition === data.edition), data);
  renderPast(pastGallery, entries.filter(entry => entry.edition < data.edition));
  showEmptyState(currentGallery, "Match albums and highlights will appear here when shared.");
  showEmptyState(pastGallery, "Photos from previous editions will appear here when shared.");
} catch {
  const notice = document.querySelector("#gallery-notice");
  notice.hidden = false;
  notice.textContent = "The gallery couldn’t load. Refresh the page to try again.";
} finally {
  currentGallery.removeAttribute("aria-busy");
  pastGallery.removeAttribute("aria-busy");
}
