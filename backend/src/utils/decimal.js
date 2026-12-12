/**
 * Exact monetary arithmetic using integer cents (fils) to avoid IEEE 754 float errors.
 * Compatible with Prisma Decimal values (which may be strings, numbers, or Prisma.Decimal).
 */
function toCents(value) {
  if (value === null || value === undefined || value === '') return 0;
  const str = String(value).trim();
  const num = Number(str);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

function fromCents(cents) {
  const safe = Math.round(Number(cents) || 0);
  return (safe / 100).toFixed(2);
}

function toNumber(value) {
  return Number(fromCents(toCents(value)));
}

function addDecimals(a, b) {
  return fromCents(toCents(a) + toCents(b));
}

function subDecimals(a, b) {
  return fromCents(Math.max(0, toCents(a) - toCents(b)));
}

function subSignedDecimals(a, b) {
  return fromCents(toCents(a) - toCents(b));
}

/**
 * Splits a total amount evenly across `count` parts, distributing any remainder cents
 * to the first parts so the sum equals `total` down to the exact cent.
 */
function splitAmount(total, count) {
  if (count <= 0) return [];
  const totalCents = toCents(total);
  const base = Math.floor(totalCents / count);
  const remainder = totalCents - base * count;
  const parts = [];
  for (let i = 0; i < count; i++) {
    parts.push(fromCents(base + (i < remainder ? 1 : 0)));
  }
  return parts;
}

module.exports = {
  toCents,
  fromCents,
  toNumber,
  addDecimals,
  subDecimals,
  subSignedDecimals,
  splitAmount,
};
