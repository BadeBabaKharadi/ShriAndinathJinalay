/** Pure, unit-testable ordering rules retained for legacy records. */
const REQUIRED = ["AjitSagarJi", "ViditSagarJi", "VijitSagarJi"];
const ALIASES = [
  ["ajitsagarji", "मुनिश्रीअजितसागरजी"],
  ["viditsagarji", "मुनिश्रीविदितसागरजी"],
  ["vijitsagarji", "ऐलकश्रीविजितसागरजी", "एलकश्रीविजितसागरजी"],
];
const normalize = (value) =>
  String(value || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097f]/g, "");

function rank(value) {
  const name = normalize(value);
  const index = ALIASES.findIndex((aliases) =>
    aliases.some((alias) => name.includes(normalize(alias))),
  );
  return index < 0 ? REQUIRED.length : index;
}

export function bothMaharajUpdated(rows) {
  const ranks = new Set(
    (Array.isArray(rows) ? rows : [])
      .map((row) => rank(row?.maharaj))
      .filter((value) => value < REQUIRED.length),
  );
  return REQUIRED.every((_, index) => ranks.has(index));
}

export function sortChowkaRows(rows) {
  return (Array.isArray(rows) ? rows : [])
    .map((row, index) => ({ row, index, rank: rank(row?.maharaj) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map(({ row }) => row);
}

export function getChowkaDateBounds(today = new Date()) {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const min = new Date(start);
  min.setDate(min.getDate() - 30);
  const toInputDate = (date) =>
    [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, "0"),
      String(date.getDate()).padStart(2, "0"),
    ].join("-");
  return { min: toInputDate(min), max: toInputDate(start) };
}

export function isValidChowkaDate(value, today = new Date()) {
  if (!value) return false;
  const { min, max } = getChowkaDateBounds(today);
  return value >= min && value <= max;
}
