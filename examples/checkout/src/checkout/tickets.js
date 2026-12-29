// A ticket is { name, when, place, cents }. Its texts come from outside this code, so they are escaped.
const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`);

const euros = (cents) => `${(cents / 100).toFixed(2)} EUR`;

export const total = (tickets) => euros(tickets.reduce((sum, { cents }) => sum + cents, 0));

export const count = (tickets) => `${tickets.length} ${tickets.length === 1 ? 'ticket' : 'tickets'}`;

export const ticketList = (tickets) => `<ul>
${tickets.map(({ name, when, place, cents }) =>
    `  <li>${[name, when, place, euros(cents)].map((text) => `<span>${escapeHtml(text)}</span>`).join(' ')}</li>`).join('\n')}
</ul>`;
