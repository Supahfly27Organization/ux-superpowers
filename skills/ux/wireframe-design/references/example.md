# Example: is my bike ready?

The screen "Repair" of a bike repair shop. Its `behavior` says: in a narrow window the question about the price, the day, the reason and the
phone number, all on the first screen. In a wide one the same column, and beside it what was done so far, open instead of behind a press.

The hardest state is the default one with a question: the customer wants to come today and has to decide something first. So it is drawn whole.
The other view shows only what changes after a yes.

## `wireframes/repair.html`

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=1400">
<title>Wireframe: Repair</title>
<link rel="stylesheet" href="wireframe.css">

<h1>Repair <span class="id">SCR-repair-aaaa</span></h1>

<section class="view">
  <h2>Default, with a question from the shop</h2>
  <div class="window" data-window="narrow">
    <div class="bar"><span class="strong">Hansa Bikes</span> <a class="push" href="#contact">Contact</a></div>
    <div class="body">
      <h1>Ticket 4127</h1>
      <p class="quiet">Blue city bike, brakes</p>
      <div class="message stack">
        <h2>We need your answer <b class="n">1</b></h2>
        <p>The chain is worn too. A new one costs 28 EUR more, 73 EUR in total.</p>
        <button class="primary">Yes, replace the chain too</button>
        <button>No, only the brakes</button>
        <p class="small">You can change the answer until we start.</p>
      </div>
      <div class="stack">
        <p class="big">Thursday, from 4 pm</p>
        <p>If you answer by 2 pm. Until then the bike waits. <b class="n">2</b></p>
        <p class="quiet">Last looked at today, 9:20</p>
      </div>
      <details><summary>What was done so far</summary></details>
      <p>Something wrong? <a href="#call">030 5550 142</a>, today until 6 pm</p>
    </div>
  </div>
  <div class="window" data-window="wide">
    <div class="bar"><span class="strong">Hansa Bikes</span> <a class="push" href="#contact">Contact</a></div>
    <div class="body cols-2">
      <div class="stack">
        <h1>Ticket 4127</h1>
        <p class="quiet">Blue city bike, brakes</p>
        <div class="message stack">
          <h2>We need your answer</h2>
          <p>The chain is worn too. A new one costs 28 EUR more, 73 EUR in total.</p>
          <div class="row"><button class="primary">Yes, replace the chain too</button> <button>No, only the brakes</button></div>
          <p class="small">You can change the answer until we start.</p>
        </div>
        <p class="big">Thursday, from 4 pm</p>
        <p>If you answer by 2 pm. Until then the bike waits.</p>
        <p class="quiet">Last looked at today, 9:20</p>
      </div>
      <div class="stack">
        <h2>What was done so far <b class="n">3</b></h2>
        <table>
          <tr><th>When</th><th>What</th><th class="num">EUR</th></tr>
          <tr><td>Tuesday, 17:45</td><td>Bike taken in: the brakes squeal and hardly grip</td><td></td></tr>
          <tr><td>Wednesday, 8:10</td><td>Brake pads worn down in front and at the back</td><td></td></tr>
          <tr><td>Wednesday, 8:15</td><td>New pads and work</td><td class="num">45.00</td></tr>
          <tr><td>Today, 9:20</td><td>Chain worn, a tooth of the sprocket still good</td><td class="num">28.00?</td></tr>
        </table>
        <p>Something wrong? <a href="#call">030 5550 142</a>, today until 6 pm</p>
        <b class="n">4</b>
      </div>
    </div>
  </div>
  <ol class="notes">
    <li>The question stands above the day, because the day depends on the answer. In a page of its own it would be missed.</li>
    <li>The day is promised only with a time for the answer. Otherwise a customer who answers at night comes for nothing.</li>
    <li>Only the wide window shows this open. It answers most calls, but on a phone it would push the phone number off the first screen.</li>
    <li>The lower half stays empty. A customer has one bike here and one thing to decide, and offers of the shop would hide it.</li>
  </ol>
</section>

<section class="view">
  <h2>Success, after a yes</h2>
  <div class="window part" data-window="narrow">
    <div class="body">
      <div class="message stack">
        <h2 class="focus">Thank you, we replace the chain too</h2>
        <p>73 EUR in total. <a href="#change">Change the answer</a></p>
      </div>
      <p class="big">Thursday, from 4 pm</p>
    </div>
  </div>
  <div class="window part" data-window="wide">
    <div class="body cols-2">
      <div class="stack">
        <div class="message stack">
          <h2 class="focus">Thank you, we replace the chain too</h2>
          <p>73 EUR in total. <a href="#change">Change the answer</a></p>
        </div>
        <p class="big">Thursday, from 4 pm</p>
      </div>
      <div class="same">What was done so far</div>
    </div>
  </div>
</section>
</html>
```

## `wireframes.json`

```json
{
  "schema": "ux/nodes@1",
  "nodes": [
    { "id": "SCR-repair-aaaa", "kind": "SCR", "title": "Repair", "deps": [] },
    {
      "id": "WIRE-repair-aaaa", "kind": "WIRE", "title": "Wireframe of Repair", "deps": ["SCR-repair-aaaa"],
      "files": ["docs/ux-superpowers/features/repair/wireframes/repair.html", "docs/ux-superpowers/features/repair/wireframes/wireframe.css"]
    }
  ]
}
```

The first node is shown only to make the example complete. It stays in `screens.json`.

## In the answer

- **Not drawn: "Prices".** The brief says that customers may read the price list, the blueprint gives the screen only to mechanics. With
  customers, the prices stand below each other without the buttons to change them, and the shop hours belong there too. Which one holds?
- **For the look:** the owner would like the day in the red of the shop sign.
