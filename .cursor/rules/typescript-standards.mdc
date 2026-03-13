---
description: TypeScript coding standards - type safety, naming, structure
globs: "**/*.{ts,tsx}"
alwaysApply: true
---

# TypeScript Standards

## Forbidden Patterns

1. **`any`** – Use `unknown` or proper types instead
2. **`as` type assertions** – Use type guards, generics, or discriminated unions instead
3. **Single-character variables** – Use descriptive names (`index`, `item`, `key` instead of `i`, `x`, `k`)
4. **`_` prefix/suffix on identifiers** – Never use `_foo`, `foo_`, or `_` alone
5. **`public` modifier** – TypeScript symbols are public by default; omit it
6. **`#private` fields** – Use TypeScript's `private` keyword instead
7. **Default exports** – Always use named exports

## Type Safety

- Prefer `unknown` over `any`; narrow with type guards before use
- Use discriminated unions to model complex state — make impossible states unrepresentable
- Use `interfaces` for object shapes (extendable, better errors); use `type` for unions, intersections, and mapped types
- Prefer `readonly` on properties that are never reassigned after construction
- Use `as const` for literal/enum-like objects instead of TypeScript `enum`
- Validate external data (API responses, user input) at runtime — do not assert types on unvalidated data

```typescript
// ❌ BAD
const value = response as User;
for (let i = 0; i < items.length; i++) { ... }
export default class Foo {}

// ✅ GOOD - type guard
function isUser(value: unknown): value is User {
  return typeof value === "object" && value !== null && "id" in value;
}

// ✅ GOOD - discriminated union
type RequestState<T> =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; data: T }
  | { status: "error"; error: string };

// ✅ GOOD - named export, descriptive variable, const assertion
export const HTTP_STATUS = { OK: 200, NOT_FOUND: 404 } as const;
type HttpStatusCode = typeof HTTP_STATUS[keyof typeof HTTP_STATUS];

// ✅ GOOD - arrow wrapper for callbacks (avoids `as`)
this.physics.add.overlap(objA, objB, (obj1, obj2) => this.handler(obj1, obj2));
```

## Naming Conventions

| Style | Use for |
|---|---|
| `UpperCamelCase` | Classes, interfaces, types, enums, decorators |
| `lowerCamelCase` | Variables, functions, methods, properties, module aliases |
| `CONSTANT_CASE` | Global constants and `as const` enum-like values |

- Treat acronyms as whole words: `loadHttpUrl`, not `loadHTTPURL`
- Names must be descriptive and clear to a new reader — no ambiguous abbreviations
- Do not encode type information in names (no `opt_`, no `IFoo` interface prefix)

## Utility Types

Prefer deriving types over duplicating them:

```typescript
// ❌ BAD - duplicated type definition
type UpdateUser = { name?: string; email?: string };

// ✅ GOOD - derived from source of truth
type UpdateUser = Partial<Omit<User, "id" | "createdAt">>;
```

Commonly useful: `Partial`, `Required`, `Pick`, `Omit`, `Record`, `Readonly`, `ReturnType`, `Awaited`

## Exhaustiveness Checking

Always add a `never` default branch in switch statements over discriminated unions:

```typescript
function handleState(state: RequestState<User>) {
  switch (state.status) {
    case "idle": return;
    case "loading": return;
    case "success": console.log(state.data); return;
    case "error": console.error(state.error); return;
    default: {
      const exhaustiveCheck: never = state;
      throw new Error(`Unhandled state: ${exhaustiveCheck}`);
    }
  }
}
```

## tsconfig Baseline

```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noFallthroughCasesInSwitch": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noImplicitReturns": true
  }
}
```
