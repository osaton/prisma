// Pure type-level repro using only core extension types (no generated client)
// Run: npx tsc -p tsconfig.build.regular.json --noEmit packages/client/tests/manual-repro/type-level-core-repro.ts

import type { InternalArgs, MergeExtArgs, TypeMapDef } from '../../src/runtime/core/types/exported/Extensions'
import type { Return } from '../../src/runtime/core/types/exported/Utils'

// Helper for compile-time assertions
type ExpectEqual<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false
type Assert<T extends true> = T

// Dummy TypeMap that avoids model keys entirely (we only test client surface)
type TM = { meta: { modelProps: never } } & TypeMapDef

// First extension: client method returns a literal
type Ext1 = InternalArgs<{}, {}, {}, { someMethod: (a: 'SomeString') => Promise<'SomeString'> }>
type M1 = MergeExtArgs<TM, {}, Ext1>
type Client1 = { [K in keyof M1['client']]: Return<M1['client'][K]> }
type R1 = Awaited<ReturnType<Client1['someMethod']>>
type _assertR1 = Assert<ExpectEqual<R1, 'SomeString'>>

// Second extension: empty; ensure chaining preserves the literal
type Ext2 = InternalArgs<{}, {}, {}, {}>
type M2 = MergeExtArgs<TM, M1, Ext2>
type Client2 = { [K in keyof M2['client']]: Return<M2['client'][K]> }
type R2 = Awaited<ReturnType<Client2['someMethod']>>
type _assertR2 = Assert<ExpectEqual<R2, 'SomeString'>>

// Simulate a method that calls its parent's method at type-level
type ChildCtx = { $parent: Client2 }
type ChildMethod = (this: ChildCtx) => Promise<Awaited<ReturnType<ChildCtx['$parent']['someMethod']>>>
type ChildReturn = Awaited<ReturnType<ChildMethod>>
type _assertChild = Assert<ExpectEqual<ChildReturn, 'SomeString'>>
