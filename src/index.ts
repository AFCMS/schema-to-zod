import { fromJSONSchema as convert, type ZodType } from "zod/v4";

import type { FromJSONSchemaOptions, InferJSONSchema, JSONSchema } from "./inference.ts";

export type { FromJSONSchemaOptions, InferJSONSchema, JSONSchema };

/** Converts with Zod's runtime and infers the parsed output from a literal JSON Schema. */
export function fromJSONSchema<
  const Schema extends JSONSchema,
  const Options extends FromJSONSchemaOptions | undefined = undefined,
>(schema: Schema, options?: Options): ZodType<InferJSONSchema<Schema, Options>> {
  // Zod reads the schema through a JSON round-trip, so it accepts readonly literals too.
  return convert(schema as Parameters<typeof convert>[0], options) as ZodType<
    InferJSONSchema<Schema, Options>
  >;
}
