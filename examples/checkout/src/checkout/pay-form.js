import { count, ticketList, total } from './tickets.js';

export const payForm = (tickets) => `<form>
  <h1>Pay</h1>
  <p>${total(tickets)}</p>
  <label>Card number <input name="card" inputmode="numeric" autocomplete="cc-number"></label>
  <button>Buy now for ${total(tickets)}</button>
</form>
<h2>${count(tickets)}</h2>
${ticketList(tickets)}`;
