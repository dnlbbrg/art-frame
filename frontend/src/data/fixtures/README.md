# Fixtures by module

`src/data/fixtures.ts` holds the shared core table and merges every `src/data/fixtures/*.ts` at load
(`import.meta.glob`, eager). Each named function export of a module is one fixture, named like the export:

```ts
import type { MockData } from "../fixtures";
export const myFixture = (nowMs: number, base: () => MockData): MockData => ({ ...base() /* derive */ });
```

`base()` builds the default fixture. A name defined twice (two modules, or a module and the core table) throws at load.
Rules: each fixture area adds only its own module `<key>.ts`; nobody appends to `fixtures.ts` or to another area's module;
a module imports only types from `../fixtures`.
