import { element, loadTournament } from './site.js?v=20261208-2';
import { loadOrganiserProfiles } from './organiser-list.js';
import { cricHeroesLink, playerPhoto, playerProfileUrl } from './roster.js?v=organiser-profiles';

function sponsorLinks(contact) {
  const links = [];
  if (typeof contact?.email === 'string' && /^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(contact.email)) {
    links.push([contact.email, `mailto:${contact.email}`]);
  }
  if (contact?.formUrl) {
    try {
      const url = new URL(contact.formUrl);
      if (url.protocol === 'https:' && !url.username && !url.password) {
        links.push(['Open the sponsor enquiry form', url.href]);
      }
    } catch {
      // Keep the remaining contact options if the form URL is invalid.
    }
  }
  return links;
}

const committee = document.getElementById('organisers');

function organiserCard({ name, player }) {
  const card = element('li', { className: 'card organiser-card' });
  const portrait = element('div', { className: 'organiser-portrait' });
  portrait.append(playerPhoto({ ...player, name }, 'lazy'));
  const details = element('div');
  details.append(element('h3', { text: name }));
  if (player) {
    details.append(element('a', { text: 'Player profile', className: 'text-link', attrs: {
      href: playerProfileUrl(player.id), 'aria-label': `Player profile for ${name}`,
    } }));
  }
  const publicLink = cricHeroesLink(player?.cricHeroesUrl);
  if (publicLink) {
    const contact = element('p');
    contact.append(element('a', { text: 'CricHeroes profile', className: 'text-link', attrs: {
      href: publicLink, 'aria-label': `CricHeroes profile for ${name}`,
    } }));
    details.append(contact);
  } else {
    details.append(element('p', { text: 'Public contact pending', className: 'muted' }));
  }
  card.append(portrait, details);
  return card;
}

try {
  const tournament = await loadTournament();
  const links = sponsorLinks(tournament.sponsorContact);
  if (links.length) {
    const paragraphs = links.map(([label, href]) => {
      const paragraph = element('p');
      paragraph.append(element('a', { text: label, className: 'text-link', attrs: { href } }));
      return paragraph;
    });
    document.getElementById('sponsor-contact').replaceChildren(...paragraphs);
    document.getElementById('sponsor-channel').hidden = false;
  }
  const profiles = await loadOrganiserProfiles(tournament);
  if (profiles.length) {
    const list = element('ul', { className: 'card-grid', attrs: { role: 'list' } });
    list.append(...profiles.map(organiserCard));
    committee.replaceChildren(list);
  } else {
    committee.replaceChildren(element('p', { text: 'Organiser names will be posted here.', className: 'empty-state' }));
  }
} catch (error) {
  console.error(error);
  committee.replaceChildren(element('p', {
    text: 'The organiser list could not load. Refresh the page to try again.',
    className: 'empty-state', attrs: { role: 'status' },
  }));
}
