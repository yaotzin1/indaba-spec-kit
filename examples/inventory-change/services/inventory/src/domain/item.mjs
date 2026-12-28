import { ValidationError } from './errors.mjs';

export const MAX_QUANTITY = 1_000_000;

export function normalizeSku(sku) {
  if (typeof sku !== 'string' || sku.trim() === '') throw new ValidationError('sku must be a non-empty string');
  return sku.trim().toUpperCase();
}

export function createItem(input) {
  if (!input || typeof input !== 'object') throw new ValidationError('input must be an object');
  const sku = normalizeSku(input.sku);
  const { name, quantity } = input;
  if (typeof name !== 'string' || name.trim() === '') throw new ValidationError('name must be a non-empty string');
  if (!Number.isInteger(quantity) || quantity < 0 || quantity > MAX_QUANTITY) {
    throw new ValidationError('quantity must be an integer from 0 to 1000000');
  }
  return { sku, name: name.trim(), quantity };
}
