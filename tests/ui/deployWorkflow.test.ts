import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The workflow is read as plain text, so no YAML parser dependency is needed.
const workflow = readFileSync('.github/workflows/deploy.yml', 'utf8')
const lines = workflow.split('\n')

// Returns the text of one job: from "  <name>:" up to the next job (or the end of the file).
const jobText = (name: string): string => {
  const start = lines.findIndex((l) => l === `  ${name}:`)
  if (start === -1) return ''
  const rest = lines.slice(start + 1)
  const end = rest.findIndex((l) => /^ {2}\S/.test(l))
  return rest.slice(0, end === -1 ? undefined : end).join('\n')
}

describe('deploy workflow', () => {
  it('pins every action to a full 40-character commit SHA', () => {
    const uses = lines.filter((l) => /^\s*-?\s*uses:/.test(l))
    expect(uses.length).toBeGreaterThan(0)
    for (const line of uses) expect(line).toMatch(/uses: [\w.-]+\/[\w.-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+/)
  })

  it('has separate build and deploy jobs', () => {
    expect(jobText('build')).not.toBe('')
    expect(jobText('deploy')).not.toBe('')
    expect(jobText('deploy')).toMatch(/needs: build/)
  })

  it('gives the build job read-only permissions', () => {
    const build = jobText('build')
    expect(build).toContain('contents: read')
    expect(build).not.toContain('pages: write')
    expect(build).not.toContain('id-token')
  })

  it('gives only the deploy job the publish permissions', () => {
    const deploy = jobText('deploy')
    expect(deploy).toContain('pages: write')
    expect(deploy).toContain('id-token: write')
  })

  it('does not hand the checkout token to later steps', () => expect(jobText('build')).toContain('persist-credentials: false'))
  it('installs without running dependency scripts', () => expect(jobText('build')).toContain('npm ci --ignore-scripts'))
  it('pins the Node.js major version', () => expect(workflow).not.toContain('lts/*'))
})
