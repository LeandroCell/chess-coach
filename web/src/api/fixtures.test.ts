import Ajv2020 from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'
import { describe, expect, it } from 'vitest'
import spec from '../../../contracts/openapi.json'
import { fixtureResponses, type ApiResponseRef } from './fixtures.ts'

// All JSON fixtures, keyed by file name.
const fixtureFiles = Object.fromEntries(
  Object.entries(
    import.meta.glob<unknown>('../../../contracts/fixtures/*.json', {
      eager: true,
      import: 'default',
    }),
  ).map(([file, data]) => [file.split('/').pop()!, data]),
)

type Json = { [key: string]: unknown }
const SCHEMA_REF = '#/components/schemas/'
const OPEN_SUFFIX = '__open'

/**
 * Copies a schema and makes object schemas reject properties the contract does
 * not declare, so fixtures cannot invent fields
 * (web/CLAUDE.md: "Fehlt ein Feld ... nicht im Frontend erfinden").
 *
 * `allOf` members stay open: with `unevaluatedProperties: false` on the
 * combined schema, JSON Schema 2020-12 still sees the properties of all
 * members. Closing a member itself would reject the other members' fields.
 */
function closeSchema(node: unknown, closeHere = true): unknown {
  if (Array.isArray(node)) return node.map((item) => closeSchema(item))
  if (node === null || typeof node !== 'object') return node
  const copy: Json = {}
  for (const [key, value] of Object.entries(node)) {
    copy[key] =
      key === 'allOf' && Array.isArray(value)
        ? value.map((member: Json) =>
            typeof member.$ref === 'string' && member.$ref.startsWith(SCHEMA_REF)
              ? { ...member, $ref: member.$ref + OPEN_SUFFIX }
              : closeSchema(member, false),
          )
        : closeSchema(value)
  }
  const isObjectSchema = copy.type === 'object' || 'allOf' in copy
  const alreadyDecided = 'additionalProperties' in copy || 'unevaluatedProperties' in copy
  return closeHere && isObjectSchema && !alreadyDecided
    ? { ...copy, unevaluatedProperties: false }
    : copy
}

/** The spec with every component schema closed, plus an open variant for use inside `allOf`. */
function strictSpec(openapi: Json): Json {
  const components = openapi.components as { schemas: Record<string, unknown> }
  const schemas: Record<string, unknown> = {}
  for (const [name, schema] of Object.entries(components.schemas)) {
    schemas[name] = closeSchema(schema)
    schemas[name + OPEN_SUFFIX] = closeSchema(schema, false)
  }
  return { ...openapi, components: { ...components, schemas } }
}

// strict: false because the OpenAPI document has keys (info, paths, ...) that are not JSON Schema keywords.
const ajv = new Ajv2020({ allErrors: true, strict: false })
addFormats(ajv)
ajv.addSchema(strictSpec(spec), 'openapi.json')

const escapePointer = (segment: string) => segment.replace(/~/g, '~0').replace(/\//g, '~1')

function validatorFor({ path, method, status }: ApiResponseRef) {
  const pointer = ['paths', path, method, 'responses', String(status), 'content']
    .map(escapePointer)
    .join('/')
  return ajv.compile({ $ref: `openapi.json#/${pointer}/application~1json/schema` })
}

describe('contract fixtures', () => {
  it('maps every fixture file to a contract response, and nothing else', () => {
    expect(Object.keys(fixtureResponses).sort()).toEqual(Object.keys(fixtureFiles).sort())
  })

  const cases = Object.entries(fixtureResponses).flatMap(([file, refs]) =>
    refs.map((ref) => ({ file, ref })),
  )

  it.each(cases)('$file matches $ref.method $ref.path $ref.status', ({ file, ref }) => {
    const validate = validatorFor(ref)
    const valid = validate(fixtureFiles[file])
    const problems = (validate.errors ?? []).map(
      (e) => `${e.instancePath || '(root)'} ${e.message} ${JSON.stringify(e.params)}`,
    )
    expect(problems, `${file} does not match the contract`).toEqual([])
    expect(valid).toBe(true)
  })
})

// Counter-checks: prove the validator would catch broken fixtures.
describe('contract validator', () => {
  const analysisRef = fixtureResponses['game-0001-analysis.json'][0]
  const analysis = fixtureFiles['game-0001-analysis.json'] as Json & { moves: Json[] }

  it('rejects a field the contract does not declare, also inside allOf schemas', () => {
    const validate = validatorFor(analysisRef)
    const [first, ...rest] = analysis.moves
    expect(validate({ ...analysis, moves: [{ ...first, invented: 1 }, ...rest] })).toBe(false)
    expect(validate.errors?.[0]).toMatchObject({
      instancePath: '/moves/0',
      params: { unevaluatedProperty: 'invented' },
    })
  })

  it('rejects a missing required field', () => {
    const validate = validatorFor(analysisRef)
    const [first, ...rest] = analysis.moves
    const withoutSan = Object.fromEntries(Object.entries(first).filter(([key]) => key !== 'san'))
    expect(validate({ ...analysis, moves: [withoutSan, ...rest] })).toBe(false)
  })
})
