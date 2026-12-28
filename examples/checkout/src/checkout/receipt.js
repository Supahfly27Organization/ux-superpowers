// Both values are numbers, so they cannot hold HTML.
export const receipt = (cents, tickets) =>
  `<h1>Paid</h1>
<p>${(cents / 100).toFixed(2)} EUR for ${Number(tickets)} tickets</p>`;
