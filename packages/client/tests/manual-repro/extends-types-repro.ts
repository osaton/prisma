// Type-only repro using actual extension types (no generated client, no runner)
// Run: npx tsc -p tsconfig.build.regular.json --noEmit packages/client/tests/manual-repro/extends-types-repro.ts

import type {
  DynamicClientExtensionArgs,
  DynamicClientExtensionThis,
  DynamicModelExtensionArgs,
  DynamicQueryExtensionArgs,
  InternalArgs,
  MergeExtArgs,
  TypeMapCbDef,
  TypeMapDef,
} from '../../src/runtime/core/types/exported/Extensions'
import type { Fn, Return } from '../../src/runtime/core/types/exported/Utils'

// Helpers
type ExpectEqual<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Assert<T extends true> = T

// Minimal TypeMap and TypeMapCb for core-level tests
type TM = { meta: { modelProps: never; txIsolationLevel?: any }; model: {}; other: {} } & TypeMapDef
type TMCb = TypeMapCbDef extends Fn<any, any> ? Fn<{ extArgs: InternalArgs }, TM> : never

// Demonstrate Dynamic* types are importable and structurally usable
type _queryArgOK = DynamicQueryExtensionArgs<{}, TM>
type _modelArgOK = DynamicModelExtensionArgs<{}, TM, TMCb, InternalArgs>
type _clientArgOK = DynamicClientExtensionArgs<{ foo?: () => number }, TM, TMCb, InternalArgs>

// Build ext1 with a literal-preserving client method via InternalArgs → MergeExtArgs
type Ext1 = InternalArgs<{}, {}, {}, { someMethod: (a: 'SomeString') => Promise<'SomeString'> }>
type M1 = MergeExtArgs<TM, {}, Ext1>
type Client1Surface = { [K in keyof M1['client']]: Return<M1['client'][K]> }
type R1 = Awaited<ReturnType<Client1Surface['someMethod']>>
type _assertR1 = Assert<ExpectEqual<R1, 'SomeString'>>

// Apply a second (empty) extension and assert literal is preserved after chaining
type Ext2 = InternalArgs<{}, {}, {}, {}>
type M2 = MergeExtArgs<TM, M1, Ext2>
type Client2Surface = { [K in keyof M2['client']]: Return<M2['client'][K]> }
type R2 = Awaited<ReturnType<Client2Surface['someMethod']>>
type _assertR2 = Assert<ExpectEqual<R2, 'SomeString'>>

// Show how a child method could reference $parent.someMethod at type level
type Client2 = DynamicClientExtensionThis<TM, TMCb, M2>
type ChildCtx = { $parent: Client2 }
type ChildMethod = (this: ChildCtx) => Promise<Awaited<ReturnType<ChildCtx['$parent']['someMethod']>>>
type ChildReturn = Awaited<ReturnType<ChildMethod>>
type _assertChild = Assert<ExpectEqual<ChildReturn, 'SomeString'>>
