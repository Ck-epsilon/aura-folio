import {
  INDEX_CHAR_BUDGET,
  SECTION_INDEX,
  SECTION_INSTRUCTIONS,
  SECTION_ORDER_INDEX,
  SECTION_ORDER_INSTRUCTIONS,
} from './constants.js'
import { indexText, instructionsText } from './prompt.js'
import { createFactsStore } from './store.js'
import { createToolDefinitions } from './tools.js'

/**
 * Wire Favilla into a host context. Sections and tool registrations are scoped
 * effects of the plugin fiber and unregister when the plugin unloads.
 */
export function createFavilla(ctx, {
  defineTool,
  now,
  indexCharBudget = INDEX_CHAR_BUDGET,
  staleAfterDays,
} = {}) {
  let sandboxPolicy
  if (ctx.fs?.sandboxMode !== undefined) {
    sandboxPolicy = typeof ctx.get === 'function' ? ctx.get('sandboxPolicy') : undefined
    if (!sandboxPolicy) sandboxPolicy = ctx.sandboxPolicy
    if (!sandboxPolicy) {
      throw new Error('favilla: the mounted filesystem confines but ctx.sandboxPolicy is missing')
    }
  }
  const store = createFactsStore({ fs: ctx.fs, now, staleAfterDays, sandboxPolicy })

  ctx.systemPrompt.section({
    name: SECTION_INSTRUCTIONS,
    order: SECTION_ORDER_INSTRUCTIONS,
    text: (context) => {
      try {
        return instructionsText(context)
      } catch {
        return ''
      }
    },
    interpolate: false,
    replacement: 'Favilla memory guidance changed; follow the current Favilla section.',
    retirement: 'Favilla memory is no longer available; its facts and tools are gone.',
  })

  ctx.systemPrompt.section({
    name: SECTION_INDEX,
    order: SECTION_ORDER_INDEX,
    text: (context) => {
      try {
        return indexText(context, { budget: indexCharBudget })
      } catch {
        return ''
      }
    },
    interpolate: false,
    replacement: 'Favilla facts changed; this is the current index.',
    retirement: 'Favilla memory is no longer available; the conclusion index is gone.',
  })

  for (const definition of createToolDefinitions({ defineTool, store })) {
    ctx.tools.register(definition)
  }
}
