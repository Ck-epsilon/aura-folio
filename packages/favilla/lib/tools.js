import { FACT_TYPES } from './constants.js'
import { fail } from './errors.js'

function currentSession(exec) {
  const session = exec?.agent?.session
  if (!session) {
    fail('FAVILLA_NO_SESSION', 'Favilla tools require an agent-bound session')
  }
  return session
}

function workspaceOf(session) {
  const cwd = session?.header?.cwd
  if (typeof cwd !== 'string' || !cwd.trim()) {
    fail('FAVILLA_NO_WORKSPACE', 'the current session has no workspace directory')
  }
  return cwd
}

function sessionIdOf(session) {
  return typeof session?.id === 'string' && session.id ? session.id : undefined
}

function textBlocks(text) {
  return [{ type: 'text', text }]
}

const ADD_OUTPUT = {
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      name: { type: 'string', required: true },
      path: { type: 'string', required: true },
      created: { type: 'string', required: true },
      modified: { type: 'string', required: true },
    },
  },
  render: (_args, value) => textBlocks(
    `Stored Favilla fact "${value.name}" at ${value.path} (created ${value.created}, modified ${value.modified}).`,
  ),
}

const UPDATE_OUTPUT = {
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      name: { type: 'string', required: true },
      path: { type: 'string', required: true },
      modified: { type: 'string', required: true },
    },
  },
  render: (_args, value) => textBlocks(
    `Updated Favilla fact "${value.name}" at ${value.path} (modified ${value.modified}).`,
  ),
}

const RETIRE_OUTPUT = {
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      name: { type: 'string', required: true },
      path: { type: 'string', required: true },
      retired: { type: 'boolean', required: true },
    },
  },
  render: (_args, value) => textBlocks(
    `Retired Favilla fact "${value.name}" (${value.path}).`,
  ),
}

const READ_OUTPUT = {
  schema: {
    type: 'object',
    additionalProperties: false,
    properties: {
      name: { type: 'string', required: true },
      path: { type: 'string', required: true },
      content: { type: 'string', required: true },
      modifiedAt: { type: 'string', required: true },
      ageDays: { type: 'integer', required: true },
      stale: { type: 'boolean', required: true },
      changed: { type: 'boolean', required: true },
      warning: { type: 'string' },
    },
  },
  render: (_args, value) => {
    const lines = [
      `Favilla fact "${value.name}" (${value.path})`,
      `last modified: ${value.modifiedAt} (${value.ageDays} days ago)`
        + (value.stale ? ' — older than 30 days; re-check before relying on it' : ''),
    ]
    if (value.changed) {
      lines.push('Note: this fact changed since your previous read in this session; the content below is current.')
    }
    if (value.warning) {
      lines.push(`Frontmatter warning: ${value.warning}`)
    }
    lines.push('', value.content)
    return textBlocks(lines.join('\n'))
  },
}

export function createToolDefinitions({ defineTool, store }) {
  if (typeof defineTool !== 'function') {
    throw new TypeError('createToolDefinitions requires defineTool')
  }

  return [
    defineTool({
      name: 'favilla_add',
      description: 'Store a settled conclusion as a new Favilla fact in this workspace (.favilla/<name>.md). Check the Favilla index first; use favilla_update when the same fact already exists. Do not store secrets, transient session state, or facts the repository already records.',
      parameters: {
        name: {
          type: 'string',
          required: true,
          description: 'Lowercase kebab-case slug (a-z, 0-9, single hyphens). Unique fact name and filename stem; must not already exist.',
        },
        description: {
          type: 'string',
          required: true,
          description: 'One-line index hook: distinguishing topic words and when this applies, not the full conclusion.',
        },
        type: {
          type: 'string',
          required: true,
          enum: FACT_TYPES,
          description: 'Fact category: decision, preference, pitfall, fact, reference, or open_question.',
        },
        content: {
          type: 'string',
          required: true,
          description: 'Self-contained Markdown body with the settled conclusion (name system, repository, command, version, error text, or path; keep searchable terms; no secrets).',
        },
        links: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional extra related fact slugs. [[slug]] references written in content are derived into links automatically.',
        },
      },
      output: ADD_OUTPUT,
      async execute(args, exec) {
        const session = currentSession(exec)
        return store.add({
          cwd: workspaceOf(session),
          sessionId: sessionIdOf(session),
          session,
          parentToken: exec?.parent?.token,
          signal: exec.signal,
          input: args,
        })
      },
    }),

    defineTool({
      name: 'favilla_update',
      description: 'Update an existing Favilla fact in place, preserving its identity and created time. Provide only the fields to change; content replaces the full body. Use this instead of favilla_add for a duplicate or revised conclusion.',
      parameters: {
        name: {
          type: 'string',
          required: true,
          description: 'Slug of the existing fact to update.',
        },
        description: {
          type: 'string',
          description: 'New one-line index hook. Omit to keep the current hook.',
        },
        type: {
          type: 'string',
          enum: FACT_TYPES,
          description: 'New category. Omit to keep the current type.',
        },
        content: {
          type: 'string',
          description: 'Replacement Markdown body. Omit to keep the current body.',
        },
        links: {
          type: 'array',
          items: { type: 'string' },
          description: 'Replacement explicit link slugs; [[slug]] references in the body are always derived. Omit to keep current links unless content changes, in which case links are derived from the new body.',
        },
      },
      output: UPDATE_OUTPUT,
      async execute(args, exec) {
        const session = currentSession(exec)
        return store.update({
          cwd: workspaceOf(session),
          session,
          parentToken: exec?.parent?.token,
          signal: exec.signal,
          name: args.name,
          changes: {
            description: args.description,
            type: args.type,
            content: args.content,
            links: args.links,
          },
        })
      },
    }),

    defineTool({
      name: 'favilla_retire',
      description: 'Remove a wrong or obsolete Favilla fact from the workspace. This deletes the fact file; use only when the conclusion is no longer true or should no longer be recalled.',
      parameters: {
        name: {
          type: 'string',
          required: true,
          description: 'Slug of the fact to retire.',
        },
      },
      output: RETIRE_OUTPUT,
      async execute(args, exec) {
        const session = currentSession(exec)
        return store.retire({
          cwd: workspaceOf(session),
          session,
          parentToken: exec?.parent?.token,
          signal: exec.signal,
          name: args.name,
        })
      },
    }),

    defineTool({
      name: 'favilla_read',
      description: 'Read one Favilla fact in full, including its last-modified time and whether the file changed since you last read it in this session. Use when an index hook looks relevant; the content is always read fresh from disk.',
      parameters: {
        name: {
          type: 'string',
          required: true,
          description: 'Slug of the fact to read.',
        },
      },
      output: READ_OUTPUT,
      async execute(args, exec) {
        const session = currentSession(exec)
        return store.read({
          cwd: workspaceOf(session),
          sessionId: sessionIdOf(session),
          signal: exec.signal,
          name: args.name,
        })
      },
    }),
  ]
}
