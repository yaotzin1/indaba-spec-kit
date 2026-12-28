export function createMemoryRepository() {
  const items = new Map();
  const copy = (value) => ({ ...value });

  return {
    has: (sku) => items.has(sku),
    get: (sku) => (items.has(sku) ? copy(items.get(sku)) : null),
    list: () => [...items.values()].sort((a, b) => (a.sku < b.sku ? -1 : 1)).map(copy),
    save: (item) => {
      items.set(item.sku, copy(item));
    },
    remove: (sku) => items.delete(sku),
  };
}
