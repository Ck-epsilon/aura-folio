/**
 * Favilla — dsh lightweight memory plugin.
 *
 * Host-only plugin: one conclusion per Markdown file under `.favilla/` in the
 * session workspace, a thin index injected through the system prompt, and
 * model-facing add/update/retire/read tools. Persistence and indexing are the
 * workspace files themselves; no parallel store, search, or background jobs.
 */
import { defineTool } from '@deepseek-ai/dsh-tools'
import { createFavilla } from './lib/plugin.js'

export const name = 'favilla'
export const inject = ['fs', 'tools', 'systemPrompt']

export function apply(ctx) {
  createFavilla(ctx, { defineTool })
}
