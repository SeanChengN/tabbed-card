import type { CardConfig, ResponsiveGridConfig } from "./types";

export function gridSettings(config: ResponsiveGridConfig) {
  const {max_columns = 2, min_column_width = 360, gap = 8} = config;
  if (!Number.isInteger(max_columns) || max_columns < 1 || max_columns > 4) {
    throw new Error('max_columns must be an integer from 1 to 4.');
  }
  if (!Number.isFinite(min_column_width) || min_column_width <= 0) {
    throw new Error('min_column_width must be a positive number.');
  }
  if (!Number.isFinite(gap) || gap < 0) throw new Error('gap must be a non-negative number.');
  return {max_columns, min_column_width, gap};
}

export function gridColumns(width: number, config: ResponsiveGridConfig): number {
  const {max_columns, min_column_width, gap} = gridSettings(config);
  return Number.isFinite(width) && width > 0
    ? Math.max(1, Math.min(max_columns, Math.floor((width + gap) / (min_column_width + gap)))) : 1;
}

export function validateGrid(config: ResponsiveGridConfig) {
  gridSettings(config);
  if (!Array.isArray(config.cards)) throw new Error('A cards array is required.');
  for (const card of config.cards) {
    if (!card || typeof card.type !== 'string') throw new Error('Each grid child needs a card type.');
    if (card.tabbed_grid !== undefined && (!card.tabbed_grid || typeof card.tabbed_grid !== 'object' || Array.isArray(card.tabbed_grid))) {
      throw new Error('tabbed_grid must be an object.');
    }
    const span = card.tabbed_grid?.span;
    if (span !== undefined && span !== 1 && span !== 'full') throw new Error('tabbed_grid.span must be 1 or full.');
  }
}

export function childConfig(config: CardConfig): CardConfig {
  const {tabbed_grid: _metadata, ...child} = config;
  return structuredClone(child);
}
