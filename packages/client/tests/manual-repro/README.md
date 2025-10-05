# Extensions typed getter + context/literal preservation – working notes

Goal

- Make `get $ctx` context-aware (root/tx) and keep strong types (including literal return types) across `$extends` chaining.

Key runtime changes (done)

- Proxy now supports accessor getters with correct `this`:
  - `addObjectProperties` exposes property descriptors
  - `createCompositeProxy` invokes accessor getters with the proxy `receiver` and returns proper descriptors for accessors (no `writable`)
- Client extension merge preserves accessors (descriptor-based) in `MergedExtensionsList`.

Tests (added)

- Unit: composite proxy calls accessor getter with receiver.
- Functional: getter `$ctx` returns correct context in root/tx and transactional visibility holds.

Type-level findings

- Core algebra preserves literals:
  - `InternalArgs → MergeExtArgs → client surface` maintains `'SomeString'` across chaining (see `type-level-core-repro.ts`).
- Widening to `string` occurs in generated `Prisma` namespace `defineExtension` typing and/or `$parent` surface, not in core types.

Repros (no runner)

- Core-only type repros (no generated client):
  - `type-level-core-repro.ts` – uses only core Extension types; asserts literal preservation
  - `extends-types-repro.ts` – imports `Dynamic*` types; models `$parent` at type level

What likely remains

- The generated `defineExtension` object overload widens client methods’ literal returns across chaining.
- `$parent` typing in the generated layer may contribute to loss of specificity.

Next steps (types)

1. Update generated `defineExtension` object overload so client `C_` methods preserve literal returns when merged (avoid widening on re-index).
2. Keep contextual `this` only where safe (avoid global `ThisType` that breaks provider suites). If needed, apply `ThisType` at the object-literal level without perturbing `R_/M_/Q_/C_` inference.
3. Ensure `$parent`’s surface in the generated layer references the precise dynamic client type, not a widened alias.

Where to look

- Core types: `packages/client/src/runtime/core/types/exported/Extensions.ts`
- Proxy/merge: `packages/client/src/runtime/core/compositeProxy/*`, `core/extensions/MergedExtensionsList.ts`
- Generated layer (object overloads/types): `packages/client-generator-*/` and emitted client namespace types.

Notes

- Avoid adding `ThisType` to core `DynamicClientExtensionArgs`; it broke provider suites. Prefer localized/contextual application or generator-only changes.
- Use the manual repros above to validate changes without the test runner.
