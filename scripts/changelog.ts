// Writes CHANGELOG.md (Dutch, then English) and patch-notes HTML per version from src/version.ts.
// Run: npx tsx scripts/changelog.ts [outDir for HTML]
import { mkdirSync, writeFileSync } from 'fs'
import { CHANGELOG } from '../src/version'

const md: string[] = ['# Airline Game: patchnotes', '']
for (const c of CHANGELOG) {
  md.push(`## Versie ${c.version} (${c.date})`, '')
  for (const g of c.nl) md.push(`### ${g.title}`, '', ...g.items.map((i) => `- ${i}`), '')
  md.push('<details><summary>English</summary>', '')
  for (const g of c.en) md.push(`### ${g.title}`, '', ...g.items.map((i) => `- ${i}`), '')
  md.push('</details>', '')
}
writeFileSync('CHANGELOG.md', md.join('\n'))

const out = process.argv[2]
if (out) {
  mkdirSync(out, { recursive: true })
  const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  for (const c of CHANGELOG) {
    const body = c.nl.map((g) => `<h2>${esc(g.title)}</h2><ul>${g.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`).join('')
    writeFileSync(
      `${out}/versie-${c.version}.html`,
      `<!DOCTYPE html><html lang="nl"><meta charset="utf-8"><title>Airline Game ${c.version}</title><style>body{font:15px/1.5 system-ui,sans-serif;max-width:720px;margin:40px auto;color:#212529}h1{color:#1864ab;margin-bottom:0}.d{color:#868e96;margin-top:4px}h2{font-size:17px;margin:22px 0 6px;color:#1864ab}li{margin:4px 0}</style><h1>✈ Airline Game, versie ${c.version}</h1><p class="d">${new Date(c.date).toLocaleDateString('nl-NL', { day: 'numeric', month: 'long', year: 'numeric' })}</p>${body}</html>`,
    )
  }
}
