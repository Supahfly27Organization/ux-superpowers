// The amount is a number of cents, so it cannot hold HTML.
export const payForm = (cents) => {
  const amount = `${(cents / 100).toFixed(2)} EUR`;
  return `<form>
  <p>Total: ${amount}</p>
  <label>Card number <input name="card" inputmode="numeric" autocomplete="cc-number"></label>
  <button>Pay ${amount}</button>
</form>`;
};
