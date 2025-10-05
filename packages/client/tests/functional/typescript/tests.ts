import assert from 'assert'
import glob from 'globby'
import path from 'path'
import ts from 'typescript'

import { keys } from '../../../../../helpers/blaze/keys'
import { map } from '../../../../../helpers/blaze/map'
import { reduce } from '../../../../../helpers/blaze/reduce'

const testsRoot = path.resolve(__dirname, '..')

const ignoredTsErrors = [`An import alias cannot reference a declaration that was exported using 'export type'`]

function getNodeAtPosition(sourceFile: ts.SourceFile, position: number): ts.Node {
  let found: ts.Node = sourceFile
  function visit(node: ts.Node) {
    if (position >= node.getStart() && position < node.getEnd()) {
      found = node
      node.forEachChild(visit)
    }
  }
  visit(sourceFile)
  return found
}

function formatDiagnosticWithContext(diagnostic: ts.Diagnostic, checker: ts.TypeChecker): string | undefined {
  if (!diagnostic.file || diagnostic.start == null) return undefined

  const sourceText = diagnostic.file.text
  const { line, character } = ts.getLineAndCharacterOfPosition(diagnostic.file, diagnostic.start)

  const lines = sourceText.split(/\r?\n/)
  const start = Math.max(0, line - 2)
  const end = Math.min(lines.length - 1, line + 2)

  const numberWidth = String(end + 1).length
  const snippet = [] as string[]
  for (let i = start; i <= end; i++) {
    const ln = String(i + 1).padStart(numberWidth, ' ')
    snippet.push(`${ln}: ${lines[i]}`)
    if (i === line) {
      snippet.push(`${' '.repeat(numberWidth + 2 + character)}^`)
    }
  }

  const code = diagnostic.code ? `TS${diagnostic.code}` : 'TS'
  const category = ts.DiagnosticCategory[diagnostic.category]
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')

  const parts = [
    `${code} ${category}: ${message}`,
    `At: ${diagnostic.file.fileName}:${line + 1}:${character + 1}`,
    snippet.join('\n'),
  ]

  // Include type information at diagnostic site and its parent to aid debugging
  try {
    const node = getNodeAtPosition(diagnostic.file, diagnostic.start)
    const parent = node.parent ?? node
    const nodeType = checker.typeToString(checker.getTypeAtLocation(node))
    const parentType = checker.typeToString(checker.getTypeAtLocation(parent))
    parts.push(`\nInferred types:`)
    parts.push(`- node <${ts.SyntaxKind[node.kind]}>: ${nodeType}`)
    parts.push(`- parent <${ts.SyntaxKind[parent.kind]}>: ${parentType}`)
    // Raw node text for precise context
    const nodeText = diagnostic.file.text.slice(node.getStart(), node.getEnd())
    parts.push(`- node text: ${nodeText}`)
    const sym = checker.getSymbolAtLocation(node)
    if (sym) {
      parts.push(`- symbol: ${checker.symbolToString(sym)}`)
    }
  } catch {}

  if (diagnostic.relatedInformation && diagnostic.relatedInformation.length > 0) {
    parts.push('\nRelated:')
    for (const info of diagnostic.relatedInformation) {
      if (!info.file || info.start == null) continue
      const { line: rl, character: rc } = ts.getLineAndCharacterOfPosition(info.file, info.start)
      const mt = (info.messageText ?? '') as string | ts.DiagnosticMessageChain
      const rmsg: string = ts.flattenDiagnosticMessageText(mt, '\n')
      const fileName = String(info.file.fileName)
      parts.push(`- ${fileName}:${rl + 1}:${rc + 1} — ${rmsg}`)
    }
  }

  return parts.join('\n')
}

function getAllTestSuiteTypeChecks(fileNames: string[]) {
  const options = ts.convertCompilerOptionsFromJson(
    require('../../../../../tsconfig.build.regular.json').compilerOptions,
    path.dirname(expect.getState().testPath),
  ).options

  // currently used to resolve `@prisma/client/runtime` for client extensions for default-index.d.ts
  // this tells it that imports from `@prisma/client/runtime` should be resolved to the runtime folder
  options.paths ??= {}
  options.paths['@prisma/client/runtime/library'] = [path.resolve(__dirname, '..', '..', '..', 'runtime', 'library')]

  const program = ts.createProgram(fileNames, {
    ...options,
    skipLibCheck: false,
    noEmit: true,
  })

  const checker = program.getTypeChecker()

  return reduce(
    program.getSemanticDiagnostics(),
    (acc, diagnostic) => {
      if (diagnostic.file) {
        const filePath = diagnostic.file.fileName
        const diagnosticMessage = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')
        const { line, character } = ts.getLineAndCharacterOfPosition(diagnostic.file, diagnostic.start!)
        const enriched = formatDiagnosticWithContext(diagnostic as ts.Diagnostic, checker)
        const fallback = `${diagnosticMessage} At: ${filePath}:${line + 1}:${character + 1}`
        const displayMessage: string = enriched ?? fallback

        // in some cases, we want to ignore certain errors that only occur in tests
        if (!process.env.CI && ignoredTsErrors.filter((e) => displayMessage.match(e)).length > 0) {
          return acc // this error only happens in watch or dev mode, so we ignore it
        }

        // Emit full diagnostic to console for maximum visibility

        console.log(
          '\n\n==== TypeScript Diagnostic Start ====\n' + displayMessage + '\n==== TypeScript Diagnostic End ====\n',
        )

        if (displayMessage) return { ...acc, ...{ [filePath]: displayMessage } }
      }

      return acc
    },
    {} as { [key: string]: string },
  )
}

describe('typescript', () => {
  const suitePaths = glob
    .sync('./**/.generated/**/*.ts', {
      ignore: ['./**/.generated/**/*.d.ts', './**/.generated/**/_schema*'],
    })
    // global.d.ts does not really need typechecking, but since no sources
    // import it directly, it has to be included in the source set in order for
    // global `describeIf` and `testIf` to be discovered
    .concat([path.resolve(__dirname, '..', 'globals.d.ts')])

  const suiteChecks = getAllTestSuiteTypeChecks(suitePaths)
  const suiteTable = map(suitePaths, (path) => [getTestSuiteDisplayName(path), path])

  if (suiteTable.length === 0) return test('No test suites found', () => {})

  test.each(suiteTable)('%s', (_, suiteFilePath) => {
    for (const checkPath of keys(suiteChecks)) {
      if (checkPath.includes(path.dirname(suiteFilePath))) {
        assert.fail(suiteChecks[checkPath])
      }
    }
  })
})

function getTestSuiteDisplayName(filePath: string) {
  const testPath = path.relative(testsRoot, filePath)
  const suiteName = testPath.replace(/^.*\.generated\//g, '')

  return suiteName
}
