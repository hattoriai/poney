import { describe, expect, it } from 'vitest'
import { appHtml, exportsToGlobal } from './app'

describe('the Poney MCP App', () => {
  it('turns a module\'s exports into a global, so the page script can use them', () => {
    const code = exportsToGlobal('const a=1;function b(){}export{a as App,b};', 'lib')
    expect(code).toBe('const a=1;function b(){}globalThis["lib"]={"App":a,"b":b};')
    const scope: Record<string, any> = {}
    new Function('globalThis', code)(scope)
    expect(scope.lib.App).toBe(1)
  })

  it('puts the drawing, the bridge and the page in one file', () => {
    const html = appHtml({ element: 'export{x as y};</script>', css: '.poney{}', bridge: 'const A=1;export{A as App};' })
    expect(html).toContain('<style>.poney{}</style>')
    expect(html).toContain('<\\/script>')
    expect(html).toContain('globalThis["__poneyMcpApps"]={"App":A}')
    expect(html).toContain('new App(')
  })

  it('says what to build when the drawing is missing', () => {
    const html = appHtml({ bridge: 'export{A as App};' })
    expect(html).toContain('npm run build -w @hattoriai/poney-element')
    expect(html).not.toContain('<script')
  })
})
