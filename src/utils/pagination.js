
export const PAGE_SIZE = 50;

export function parsePage(value) {
  const page =
    value === undefined ? 1 : Number(value);

  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    page > 10000
  ) {
    return null;
  }

  return page;
}

export function paginationOptions(page) {
  return {
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE + 1,
  };
}

export function paginatedResult(
  items,
  page,
  key
) {
  return {
    [key]: items.slice(0, PAGE_SIZE),
    page,
    hasMore: items.length > PAGE_SIZE,
  };
}
