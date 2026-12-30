// Amounts are stored as integer minor units. Display divides by 100
// because INR and USD both use two decimal places.
// Screens show whole units only, so 54917 paise displays as 549.
function formatMajorUnits(
  amountMinor: number,
  options?: { grouping?: boolean },
) {
  const wholeUnits = Math.round(amountMinor / 100);

  if (options?.grouping) {
    return wholeUnits.toLocaleString("en-IN", {
      maximumFractionDigits: 0,
    });
  }

  return String(wholeUnits);
}

export function formatAmount(amountMinor: number, currency: string) {
  return `${formatMajorUnits(amountMinor)} ${currency}`;
}

// Vendor screens show rupees with the ₹ symbol and thousands commas,
// matching how people usually read Indian amounts: ₹3,399.
export function formatInr(amountMinor: number) {
  return `₹${formatMajorUnits(amountMinor, { grouping: true })}`;
}

export function toMajorUnits(amountMinor: number) {
  return amountMinor / 100;
}
