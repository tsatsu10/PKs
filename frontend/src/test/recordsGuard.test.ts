// @vitest-environment node
// The database writes audit rows and notifications now (triggers and RPCs). A client write would
// duplicate them, so no source file may insert into either table.
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const walk = (dir: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)],
  )
const sources = walk(src).filter((f) => /\.(js|jsx|ts|tsx)$/.test(f) && !/\.test\./.test(f))

const BAD: Array<{ name: string; re: RegExp; sample: string }> = [
  {
    name: 'notifications insert/upsert',
    re: /\.from\(\s*['"]notifications['"]\s*\)\s*\.(insert|upsert)\(/,
    sample: "await supabase.from('notifications').insert({ user_id })",
  },
  {
    name: 'audit_logs write',
    re: /\.from\(\s*['"]audit_logs['"]\s*\)[^;]*\.(insert|update|upsert|delete)\(/,
    sample: "await supabase.from('audit_logs').upsert(row)",
  },
  {
    name: 'webhook-deliver call',
    re: /functions\s*\.invoke\(\s*['"]webhook-deliver['"]/,
    sample: "await supabase.functions\n    .invoke('webhook-deliver', { body })",
  },
]

describe('records are written by the database', () => {
  for (const { name, re, sample } of BAD) {
    it(`the pattern for ${name} matches a known-bad sample`, () => {
      expect(re.test(sample)).toBe(true)
    })
    it(`no source file has a client ${name}`, () => {
      const hits = sources
        .filter((f) => re.test(fs.readFileSync(f, 'utf8')))
        .map((f) => path.relative(src, f).split(path.sep).join('/'))
      expect(hits).toEqual([])
    })
  }
  it('the client write helpers are gone', () => {
    expect(fs.existsSync(path.join(src, 'lib/audit.js'))).toBe(false)
    expect(fs.existsSync(path.join(src, 'lib/notifications.js'))).toBe(false)
    expect(fs.existsSync(path.join(src, 'lib/webhooks.js'))).toBe(false)
  })
})
