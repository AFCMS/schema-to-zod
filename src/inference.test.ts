import { expectTypeOf, test } from "vitest";
import type * as z from "zod/v4";

import {
  fromJSONSchema,
  type FromJSONSchemaOptions,
  type InferJSONSchema,
  type JSONSchema,
} from "./index.ts";

test("infers scalar, enum, union and boolean schemas", () => {
  expectTypeOf<InferJSONSchema<{ type: "string" }>>().toEqualTypeOf<string>();
  expectTypeOf<InferJSONSchema<{ type: readonly ["number", "null", "boolean"] }>>().toEqualTypeOf<
    number | null | boolean
  >();
  expectTypeOf<InferJSONSchema<{ const: false }>>().toEqualTypeOf<false>();
  expectTypeOf<
    InferJSONSchema<{ enum: readonly ["a", 0, true, null]; const: "a" }>
  >().toEqualTypeOf<"a" | 0 | true | null>();
  expectTypeOf<InferJSONSchema<{ enum: readonly [] }>>().toEqualTypeOf<never>();
  expectTypeOf<InferJSONSchema<{ not: {} }>>().toEqualTypeOf<never>();
  expectTypeOf<InferJSONSchema<false>>().toEqualTypeOf<never>();
  expectTypeOf<InferJSONSchema<true>>().toEqualTypeOf<unknown>();
  expectTypeOf<InferJSONSchema<{}>>().toEqualTypeOf<unknown>();
});

test("infers named object keys, defaults, required boolean and numeric properties", () => {
  const document = {
    type: "object",
    properties: {
      kind: { const: "message" },
      note: { type: ["string", "null"] },
      data: true,
      count: { type: "integer", default: "auto" },
      5: { type: "boolean" },
      ["__proto__"]: { type: "string" },
    },
    required: ["kind", "data", "count", "5", "__proto__", "ignored"],
    additionalProperties: false,
  } as const satisfies JSONSchema;

  const schema = fromJSONSchema(document);
  expectTypeOf<z.output<typeof schema>>().toEqualTypeOf<{
    kind: "message";
    note?: string | null | undefined;
    data: unknown;
    count: number | "auto";
    5: boolean;
  }>();
  expectTypeOf<z.input<typeof schema>>().toEqualTypeOf<unknown>();
});

test("does not claim keys are required when the required list is widened", () => {
  type Widened = {
    type: "object";
    properties: { name: { type: "string" } };
    required: readonly "name"[];
    additionalProperties: false;
  };
  expectTypeOf<InferJSONSchema<Widened>>().toEqualTypeOf<{ name?: string | undefined }>();
});

test("infers homogeneous dictionaries without misrepresenting typed extras on a named shape", () => {
  const dictionary = fromJSONSchema({ type: "object", additionalProperties: { type: "integer" } });
  const mixed = fromJSONSchema({
    type: "object",
    properties: { name: { type: "string" } },
    required: ["name"],
    additionalProperties: { type: "integer" },
  });
  const open = fromJSONSchema({
    type: "object",
    properties: { label: { type: "string" } },
    required: ["label"],
  });
  type Mixed = z.output<typeof mixed>;
  type VariantDictionary = InferJSONSchema<{
    type: "object";
    properties: { first: { type: "string" } } | { second: { type: "boolean" } };
    additionalProperties: { type: "integer" };
  }>;

  expectTypeOf<z.output<typeof dictionary>>().toEqualTypeOf<Record<string, number>>();
  expectTypeOf<Mixed["name"]>().toEqualTypeOf<string>();
  expectTypeOf<Mixed["extra"]>().toEqualTypeOf<unknown>();
  expectTypeOf<VariantDictionary["first"]>().toEqualTypeOf<unknown>();
  expectTypeOf<z.output<typeof open>>().toEqualTypeOf<
    { label: string } & Record<string, unknown>
  >();
});

test("infers homogeneous arrays and both tuple dialects", () => {
  expectTypeOf<InferJSONSchema<{ type: "array"; items: { type: "boolean" } }>>().toEqualTypeOf<
    boolean[]
  >();
  expectTypeOf<InferJSONSchema<{ type: "array"; items: false }>>().toEqualTypeOf<never[]>();
  expectTypeOf<
    InferJSONSchema<{
      type: "array";
      prefixItems: readonly [{ type: "string" }, { type: "integer" }];
      minItems: 1;
      items: false;
    }>
  >().toEqualTypeOf<[string, (number | undefined)?]>();
  expectTypeOf<
    InferJSONSchema<{
      type: "array";
      items: readonly [{ type: "string" }];
      minItems: 1;
      additionalItems: { type: "boolean" };
    }>
  >().toEqualTypeOf<[string, ...boolean[]]>();
  expectTypeOf<
    InferJSONSchema<{
      type: "array";
      prefixItems: readonly [{ type: "string" }];
      items: false;
    }>
  >().toEqualTypeOf<[(string | undefined)?]>();
});

test("uses Zod's actual composition order", () => {
  expectTypeOf<
    InferJSONSchema<{
      type: "string";
      anyOf: readonly [{ const: "ready" }, { const: 1 }];
    }>
  >().toEqualTypeOf<"ready">();
  expectTypeOf<
    InferJSONSchema<{
      anyOf: readonly [{ const: "old" }];
      oneOf: readonly [{ const: "new" }, { type: "number" }];
    }>
  >().toEqualTypeOf<"new" | number>();
  expectTypeOf<
    InferJSONSchema<{
      allOf: readonly [
        { anyOf: readonly [{ const: "a" }, { type: "integer" }] },
        { type: "integer" },
      ];
    }>
  >().toEqualTypeOf<number>();
});

test("resolves escaped local definitions and stops expanding recursive references", () => {
  const schema = fromJSONSchema({
    $defs: { "a/b~c": { type: "string" } },
    $ref: "#/$defs/a~1b~0c",
  });
  expectTypeOf<z.output<typeof schema>>().toEqualTypeOf<string>();
  expectTypeOf<InferJSONSchema<{ $ref: "#anchor" }>>().toEqualTypeOf<unknown>();
  expectTypeOf<InferJSONSchema<{ $ref: "#" }>>().toEqualTypeOf<unknown>();
  expectTypeOf<
    InferJSONSchema<{
      $schema: "http://json-schema.org/draft-07/schema#";
      $ref: "#/definitions/id";
      definitions: { id: { type: "integer" } };
    }>
  >().toEqualTypeOf<number>();
});

test("accounts for readOnly, unvalidated defaults and dialect-sensitive nullable", () => {
  const schema = fromJSONSchema({
    type: "array",
    items: { type: "number" },
    readOnly: true,
    default: ["unvalidated"],
  });
  const openapi = fromJSONSchema(
    { type: "string", nullable: true },
    { defaultTarget: "openapi-3.0" },
  );
  const nullableSource = { type: "string", nullable: true } as const;
  const nullableOptions = { defaultTarget: "openapi-3.0" } as const;
  const explicitGeneric = fromJSONSchema<typeof nullableSource, typeof nullableOptions>(
    nullableSource,
    nullableOptions,
  );
  const defaultDialect = fromJSONSchema(nullableSource, undefined);
  const draft = fromJSONSchema(
    {
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "string",
      nullable: true,
    },
    { defaultTarget: "openapi-3.0" },
  );
  type Dynamic = InferJSONSchema<{ type: "string"; nullable: true }, FromJSONSchemaOptions>;
  type OptionalTarget = InferJSONSchema<
    typeof nullableSource,
    {} | { defaultTarget: "openapi-3.0" }
  >;

  expectTypeOf<z.output<typeof schema>>().toEqualTypeOf<readonly number[] | ["unvalidated"]>();
  expectTypeOf<z.output<typeof openapi>>().toEqualTypeOf<string | null>();
  expectTypeOf<z.output<typeof explicitGeneric>>().toEqualTypeOf<string | null>();
  expectTypeOf<z.output<typeof defaultDialect>>().toEqualTypeOf<string>();
  expectTypeOf<z.output<typeof draft>>().toEqualTypeOf<string>();
  expectTypeOf<Dynamic>().toEqualTypeOf<string | null>();
  expectTypeOf<OptionalTarget>().toEqualTypeOf<string | null>();
  expectTypeOf<InferJSONSchema<{ type: "string"; nullable: true }>>().toEqualTypeOf<string>();
});

test("does not invent output types for widened schemas", () => {
  expectTypeOf<InferJSONSchema<JSONSchema>>().toEqualTypeOf<unknown>();
  expectTypeOf<
    InferJSONSchema<{ type: "object"; enum?: readonly [null] }>
  >().toEqualTypeOf<unknown>();
});
