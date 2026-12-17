
const idPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidId(value) {
  return (
    typeof value === 'string' &&
    idPattern.test(value)
  );
}
