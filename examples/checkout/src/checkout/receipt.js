import { count, ticketList, total } from './tickets.js';

export const receipt = (tickets) => `<h1>Paid in full</h1>
<p>${total(tickets)} for ${count(tickets)}</p>
${ticketList(tickets)}`;
