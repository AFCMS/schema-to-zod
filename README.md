# @afcms/schema-to-zod

A typed wrapper around Zod Classic's experimental `z.fromJSONSchema()`. It delegates validation to Zod and infers the parsed output from literal JSON Schemas.

```sh
pnpm add @afcms/schema-to-zod zod@~4.6.7
```

```ts
import { fromJSONSchema, type JSONSchema } from "@afcms/schema-to-zod";
import type { infer as Infer } from "zod/v4";

const source = {
  type: "object",
  properties: {
    id: { type: "integer" },
    status: { enum: ["draft", "published"] },
  },
  required: ["id"],
  additionalProperties: false,
} as const satisfies JSONSchema;

const Document = fromJSONSchema(source);
type Document = Infer<typeof Document>;
// { id: number; status?: "draft" | "published" | undefined }

Document.parse({ id: 1 });
```

- `InferJSONSchema<typeof source>` gives the same output type without creating a validator. Widened schemas infer `unknown` where their output cannot be determined. For a schema loaded from JSON at runtime, supply a validated `JSONSchema` value; a TypeScript assertion alone does not validate it.
- Inference covers scalars, enums, constants, arrays, tuples, object properties, composition, and references to the root or named definitions. Deep recursion falls back to `unknown`. Typed extra properties are inferred for dictionaries; with named properties or patterns, extra values are typed as `unknown`.
- Runtime constraints, defaults, unsupported keywords, and conversion errors follow [Zod](https://zod.dev/json-schema#zfromjsonschema), not a separate JSON Schema validator. Defaults can be returned without validation. `fromJSONSchema(source, options)` forwards Zod's `defaultTarget` and `registry` options. The Zod input type stays `unknown`.

Run `pnpm typecheck` and `pnpm test --run --coverage` for inference and runtime checks. See [the maintenance skill](.agents/skills/maintain-zod-inference/SKILL.md) when updating Zod.
