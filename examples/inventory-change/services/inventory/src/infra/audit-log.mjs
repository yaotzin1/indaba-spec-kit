export function createAuditLog() {
  const entries = [];
  return {
    record: (type, sku, data = {}) => {
      entries.push({ type, sku, data: { ...data } });
    },
    entries: () => entries.map((entry) => ({ ...entry, data: { ...entry.data } })),
  };
}
