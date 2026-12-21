import { element, loadTournament } from './site.js?v=20261208-2';
import { loadOrganiserProfiles } from './organiser-list.js?v=manual-organisers';
import { cricHeroesLink, playerPhoto, playerProfileUrl } from './roster.js?v=organiser-profiles';

function contactLinks(contact) {
  const links = [];
  const email = typeof contact?.email === 'string' ? contact.email.trim() : '';
  if (/^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)) {
    links.push([`Email: ${email}`, `mailto:${email}`]);
  }
  const whatsapp = typeof contact?.whatsapp === 'string' ? contact.whatsapp.trim().replace(/[ ()-]/g, '') : '';
  if (/^\+?[1-9]\d{6,14}$/.test(whatsapp)) {
    const number = whatsapp.replace(/^\+/, '');
    links.push([`WhatsApp: +${number}`, `https://wa.me/${number}`]);
  }
  return links;
}

function sponsorLinks(contact) {
  const links = contactLinks(contact);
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

function organiserCard({ name, player, publicContact }) {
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
  }
  const links = contactLinks(publicContact);
  if (!links.length) {
    details.append(element('p', { text: 'Public contact pending', className: 'muted' }));
  }
  for (const [label, href] of links) {
    const paragraph = element('p', { className: 'organiser-contact' });
    paragraph.append(element('a', { text: label, className: 'text-link', attrs: {
      href, 'aria-label': `${label} for ${name}`,
    } }));
    details.append(paragraph);
  }
  card.append(portrait, details);
  return card;
}

try {
  const tournament = await loadTournament();
  const links = sponsorLinks(tournament.sponsorContact);
  if (links.length) {
    const paragraphs = links.map(([label, href]) => {
      const paragraph = element('p', { className: 'organiser-contact' });
      paragraph.append(element('a', { text: label, className: 'text-link', attrs: { href } }));
      return paragraph;
    });
    const sharedContact = document.getElementById('sponsor-contact');
    sharedContact.replaceChildren(...paragraphs);
    sharedContact.hidden = false;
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
