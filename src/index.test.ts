import { expect, test } from "vitest";
import * as z from "zod/v4";

import arrays from "./fixtures/arrays.json";
import composition from "./fixtures/composition.json";
import objects from "./fixtures/objects.json";
import scalars from "./fixtures/scalars.json";
import unsupported from "./fixtures/unsupported.json";
import { fromJSONSchema, type FromJSONSchemaOptions, type JSONSchema } from "./index.ts";

interface Fixture {
  name: string;
  schema: unknown;
  valid: readonly { input: unknown; output?: unknown }[];
  invalid: readonly unknown[];
  options?: unknown;
}

const fixtures: Fixture[] = [...arrays, ...composition, ...objects, ...scalars];

test.each(fixtures)("$name", ({ schema, valid, invalid, options }) => {
  // JSON imports widen literals; the fixture suite exercises runtime conversion.
  const validator = fromJSONSchema(schema as JSONSchema, options as FromJSONSchemaOptions);
  for (const example of valid) {
    expect(validator.parse(example.input)).toEqual(
      "output" in example ? example.output : example.input,
    );
  }
  for (const input of invalid) {
    expect(validator.safeParse(input).success).toBe(false);
  }
});

test.each(unsupported)("propagates Zod's error for $name", ({ schema, message }) => {
  expect(() => fromJSONSchema(schema as JSONSchema)).toThrow(message);
});

test("returns a Classic Zod schema and forwards registry options", async () => {
  const registry = z.registry<{ title: string }>();
  const schema = fromJSONSchema(
    { type: "string", title: "Handle", description: "Public handle" },
    { registry },
  );

  expect(schema).toBeInstanceOf(z.ZodType);
  expect(schema.description).toBe("Public handle");
  expect(registry.get(schema)).toEqual({ title: "Handle" });
  expect(z.object({ handle: schema }).parse({ handle: "ada" })).toEqual({ handle: "ada" });
  await expect(schema.parseAsync("ada")).resolves.toBe("ada");
});

test("preserves Zod's default and readOnly behavior", () => {
  const schema = fromJSONSchema({
    type: "array",
    items: { type: "integer" },
    readOnly: true,
    default: ["unvalidated"],
  });

  expect(schema.parse(undefined)).toEqual(["unvalidated"]);
  expect(Object.isFrozen(schema.parse(undefined))).toBe(false);
  expect(Object.isFrozen(schema.parse([1, 2]))).toBe(true);
});

test("Zod omits a declared __proto__ property from output", () => {
  const schema = fromJSONSchema({
    type: "object",
    properties: { ["__proto__"]: { type: "string" } },
    required: ["__proto__"],
    additionalProperties: false,
  });
  const result = schema.parse({ ["__proto__"]: "ignored" });
  expect(result).toEqual({});
  expect(Object.getPrototypeOf(result)).toBe(Object.prototype);
});
