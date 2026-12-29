# Example: the app of a bike repair shop

Customers look up their repair, and mechanics work with the same app. The brief says: 60 to 80 open tickets, two or three mechanics who
stand at the bench with a tablet, and customers who come through the link on their paper ticket. The seven screens are settled.

| Screen | Roles | How often |
|---|---|---|
| Repair | customer | Once or twice for each repair |
| Hours and contact | customer, mechanic | Customer: when something is wrong. Mechanic: twice a year, assumed |
| Tickets | mechanic | All day |
| Ticket | mechanic | All day |
| New ticket | mechanic | 10 to 15 times a day |
| Parts on order | mechanic | Every morning |
| Prices | mechanic | Once a month |

## `navigation.json`

```json
{
  "schema": "ux/nodes@1",
  "nodes": [
    { "id": "SCR-repair-aaaa", "kind": "SCR", "title": "Repair", "deps": [], "roles": ["customer"] },
    { "id": "SCR-contact-aaaa", "kind": "SCR", "title": "Hours and contact", "deps": [], "roles": ["customer", "mechanic"] },
    { "id": "SCR-tickets-aaaa", "kind": "SCR", "title": "Tickets", "deps": [], "roles": ["mechanic"] },
    { "id": "SCR-ticket-aaaa", "kind": "SCR", "title": "Ticket", "deps": [], "roles": ["mechanic"] },
    { "id": "SCR-new-aaaa", "kind": "SCR", "title": "New ticket", "deps": [], "roles": ["mechanic"] },
    { "id": "SCR-parts-aaaa", "kind": "SCR", "title": "Parts on order", "deps": [], "roles": ["mechanic"] },
    { "id": "SCR-prices-aaaa", "kind": "SCR", "title": "Prices", "deps": [], "roles": ["mechanic"] },
    {
      "id": "NAV-main-aaaa", "kind": "NAV", "title": "Main menu",
      "deps": ["SCR-repair-aaaa", "SCR-contact-aaaa", "SCR-tickets-aaaa", "SCR-new-aaaa", "SCR-parts-aaaa", "SCR-prices-aaaa"],
      "items": [
        { "label": "My repair", "target": "SCR-repair-aaaa", "roles": ["customer"] },
        { "label": "Tickets", "target": "SCR-tickets-aaaa", "roles": ["mechanic"] },
        { "label": "New ticket", "target": "SCR-new-aaaa", "roles": ["mechanic"] },
        { "label": "Parts on order", "target": "SCR-parts-aaaa", "roles": ["mechanic"] },
        { "label": "Prices", "target": "SCR-prices-aaaa", "roles": ["mechanic"], "group": "Shop" },
        { "label": "Hours and contact", "target": "SCR-contact-aaaa", "roles": ["customer", "mechanic"], "group": "Shop" }
      ],
      "place": "Wide: a column on the left, the group Shop at its foot. Narrow: a bar at the bottom. Mechanics have Shop as its last place, which opens the group. Customers have only two entries, so both stand in the bar",
      "search": "Mechanics: yes, one field at the top of Tickets, for ticket number and customer name. A customer on the phone gives one of the two, and 60 to 80 tickets do not fit on a tablet. It also finds tickets that were picked up. Finding nothing leads to New ticket, with the name filled in. Customers: no, they have one repair and come through its link"
    },
    {
      "id": "NAV-rows-aaaa", "kind": "NAV", "title": "From a list to one ticket", "deps": ["SCR-tickets-aaaa", "SCR-parts-aaaa", "SCR-ticket-aaaa"],
      "on": ["SCR-tickets-aaaa", "SCR-parts-aaaa"],
      "items": [{ "label": "Number and bike of the ticket", "target": "SCR-ticket-aaaa", "roles": ["mechanic"] }],
      "place": "The whole row, in both windows"
    }
  ]
}
```

The seven `SCR` nodes are shown only to make the example complete. They stay as they are in `screens.json`.

## In the answer

| Role | Screen | Path |
|---|---|---|
| Customer | Repair | First screen |
| Customer | Hours and contact | One press |
| Mechanic | Tickets, New ticket, Parts on order | One press each |
| Mechanic | Ticket | Tickets, row. Or Parts on order, row |
| Mechanic | Prices, Hours and contact | Shop, then the entry. Wide: one press |

- **Not in the menu:** Ticket. Nobody wants "a ticket", they want one from the list.
- **Changed name:** "Orders" became "Parts on order", because customers also speak of their order.
- **Proposal, no screen has it yet:** a mark at "Parts on order" when a part has arrived.
- **Assumed:** mechanics rarely need their own opening hours.
