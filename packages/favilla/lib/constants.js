/** Fixed Favilla parameters (Favilla.md §7). */
export const PLUGIN_NAME = 'favilla'
export const STORE_DIR = '.favilla'

export const FACT_TYPES = Object.freeze([
  'decision',
  'preference',
  'pitfall',
  'fact',
  'reference',
  'open_question',
])

export const TYPE_ORDER = Object.freeze(
  Object.fromEntries(FACT_TYPES.map((type, index) => [type, index])),
)

export const SLUG_MAX_LENGTH = 64
export const INDEX_CHAR_BUDGET = 2000
export const STALE_AFTER_DAYS = 30
export const DAY_MS = 24 * 60 * 60 * 1000

/** Prompt section positions: after session-query guidance, before goal guidance. */
export const SECTION_ORDER_INSTRUCTIONS = 2350
export const SECTION_ORDER_INDEX = 2351
export const SECTION_INSTRUCTIONS = 'favilla:instructions'
export const SECTION_INDEX = 'favilla:index'
