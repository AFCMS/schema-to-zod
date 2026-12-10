import type { fromJSONSchema } from "zod/v4";

type ReadonlySchema<Value> = Value extends object
  ? { readonly [Key in keyof Value]: ReadonlySchema<Value[Key]> }
  : Value;

export type JSONSchema = ReadonlySchema<Parameters<typeof fromJSONSchema>[0]>;
export type FromJSONSchemaOptions = NonNullable<Parameters<typeof fromJSONSchema>[1]>;

/** The parsed output, not the set of all inputs that can pass validation. */
export type InferJSONSchema<
  Schema extends JSONSchema,
  Options extends FromJSONSchemaOptions | undefined = undefined,
> = Schema extends unknown
  ? Infer<Schema, Schema, Extract<Get<Options, "defaultTarget">, Target>, []>
  : never;

type Target = FromJSONSchemaOptions["defaultTarget"];
type Depth = readonly unknown[];
type Next<Level extends Depth> = [...Level, unknown];
type Get<Value, Key> = Value extends unknown
  ? Key extends keyof Value
    ? Value[Key]
    : undefined
  : never;
type KeysOfUnion<Value> = Value extends unknown ? keyof Value : never;
type Simplify<Value> = { [Key in keyof Value]: Value[Key] };
type ShapeKeyword = "$ref" | "const" | "enum" | "type" | "anyOf" | "oneOf" | "allOf" | "not";
type OptionalKeyword<Schema, Keys> = {
  [Key in Extract<keyof Schema, Keys>]: undefined extends Schema[Key] ? Key : never;
}[Extract<keyof Schema, Keys>];

// Limit recursive schemas, and don't guess which converter branch a widened schema will take.
type Infer<Schema, Root, Dialect extends Target, Level extends Depth> = Level["length"] extends 12
  ? unknown
  : Schema extends false
    ? never
    : Schema extends object
      ? OptionalKeyword<Schema, ShapeKeyword> extends never
        ? WithDefault<Schema, Decorated<Schema, Root, Dialect, Next<Level>>>
        : unknown
      : unknown;

// Zod returns defaults without parsing them, so even a mismatched default can be emitted.
type WithDefault<Schema, Value> = Value | MutableJSON<Exclude<Get<Schema, "default">, undefined>>;
type MutableJSON<Value> = Value extends object
  ? { -readonly [Key in keyof Value]: MutableJSON<Value[Key]> }
  : Value;

type Decorated<Schema, Root, Dialect extends Target, Level extends Depth> = ApplyReadonly<
  Schema,
  Composed<Schema, Root, Dialect, Level> | Nullable<Schema, Root, Dialect>
>;
type ApplyReadonly<Schema, Value> = Schema extends { readonly readOnly: true }
  ? Readonly<Value>
  : Value;

type Nullable<Schema, Root, Dialect extends Target> = "openapi-3.0" extends Dialect
  ? true extends Get<Schema, "nullable">
    ? Get<Root, "$schema"> extends NonNullable<Get<Exclude<JSONSchema, boolean>, "$schema">>
      ? never
      : null
    : never
  : never;

type Composed<Schema, Root, Dialect extends Target, Level extends Depth> = Schema extends
  | { readonly type: unknown }
  | { readonly enum: unknown }
  | { readonly const: unknown }
  ? Base<Schema, Root, Dialect, Level> &
      UnionKeyword<Get<Schema, "anyOf">, Root, Dialect, Level> &
      UnionKeyword<Get<Schema, "oneOf">, Root, Dialect, Level> &
      AllOf<Get<Schema, "allOf">, Root, Dialect, Level>
  : // With no explicit type, Zod replaces (rather than intersects) the previous validator.
    Schema extends { readonly allOf: infer Parts }
    ? AllOf<Parts, Root, Dialect, Level>
    : Schema extends { readonly oneOf: infer Parts }
      ? UnionKeyword<Parts, Root, Dialect, Level>
      : Schema extends { readonly anyOf: infer Parts }
        ? UnionKeyword<Parts, Root, Dialect, Level>
        : Base<Schema, Root, Dialect, Level>;

type UnionKeyword<
  Parts,
  Root,
  Dialect extends Target,
  Level extends Depth,
> = Parts extends readonly unknown[] ? Infer<Parts[number], Root, Dialect, Level> : unknown;

type AllOf<
  Parts,
  Root,
  Dialect extends Target,
  Level extends Depth,
  Value = unknown,
> = Parts extends readonly [infer First, ...infer Rest]
  ? AllOf<Rest, Root, Dialect, Level, Value & Infer<First, Root, Dialect, Level>>
  : Value;

type Base<Schema, Root, Dialect extends Target, Level extends Depth> = Schema extends {
  readonly not: infer Not extends object;
}
  ? keyof Not extends never
    ? never
    : unknown
  : Schema extends { readonly $ref: infer Ref extends string }
    ? Infer<ResolveRef<Ref, Root>, Root, Dialect, Level>
    : Schema extends { readonly enum: readonly (infer Member)[] }
      ? Member
      : Schema extends { readonly const: infer Literal }
        ? Literal
        : TypeOutput<TypeNames<Get<Schema, "type">>, Schema, Root, Dialect, Level>;

type TypeNames<Type> = Type extends readonly unknown[] ? Type[number] : Type;
type TypeOutput<
  Type,
  Schema,
  Root,
  Dialect extends Target,
  Level extends Depth,
> = Type extends "string"
  ? string
  : Type extends "number" | "integer"
    ? number
    : Type extends "boolean"
      ? boolean
      : Type extends "null"
        ? null
        : Type extends "array"
          ? ArrayOutput<Schema, Root, Dialect, Level>
          : Type extends "object"
            ? ObjectOutput<Schema, Root, Dialect, Level>
            : unknown;

// Zod resolves the root and named definitions, not general JSON Pointers.
type ResolveRef<Ref extends string, Root> = Ref extends "#"
  ? Root
  : Ref extends `#/${"$defs" | "definitions"}/${infer Name}`
    ? Name extends "" | `${string}/${string}`
      ? unknown
      : OptionalKeyword<Root, "$defs"> extends never
        ? Get<
            Root extends { readonly $defs: infer Defs } ? Defs : Get<Root, "definitions">,
            Unescape<Name>
          >
        : unknown
    : unknown;

type Unescape<Name extends string> = Name extends `${infer Head}~${infer Tail}`
  ? Tail extends `1${infer Rest}`
    ? `${Head}/${Unescape<Rest>}`
    : Tail extends `0${infer Rest}`
      ? `${Head}~${Unescape<Rest>}`
      : `${Head}~${Unescape<Tail>}`
  : Name;

type Properties<Schema> = Schema extends { readonly properties: infer Props } ? Props : {};
type PropertyKeys<Props> = Exclude<Extract<keyof Props, string | number>, "__proto__">;
type RequiredKey<Key, Keys> = Keys extends readonly [infer First, ...infer Rest]
  ? [First] extends [Key]
    ? true
    : RequiredKey<Key, Rest>
  : false;

type ObjectShape<Props, Required, Root, Dialect extends Target, Level extends Depth> = Simplify<
  {
    -readonly [
      Key in PropertyKeys<Props> as RequiredKey<`${Key}`, Required> extends true ? Key : never
    ]-?: Infer<Props[Key], Root, Dialect, Level>;
  } & {
    -readonly [
      Key in PropertyKeys<Props> as RequiredKey<`${Key}`, Required> extends true ? never : Key
    ]?: Infer<Props[Key], Root, Dialect, Level> | undefined;
  }
>;

type ObjectOutput<
  Schema,
  Root,
  Dialect extends Target,
  Level extends Depth,
  Shape = ObjectShape<Properties<Schema>, Get<Schema, "required">, Root, Dialect, Level>,
> = Schema extends { readonly additionalProperties: false; readonly patternProperties?: never }
  ? Shape
  : keyof Shape extends never
    ? Record<string, ExtraProperty<Schema, Root, Dialect, Level>>
    : // An index signature cannot exclude named properties, which may have unrelated types.
      Shape & Record<string, unknown>;

type ExtraProperty<Schema, Root, Dialect extends Target, Level extends Depth> =
  KeysOfUnion<Get<Schema, "properties">> extends never
    ? Schema extends {
        readonly patternProperties?: never;
        readonly additionalProperties: infer Extra extends object;
      }
      ? Infer<Extra, Root, Dialect, Level>
      : unknown
    : unknown;

type ArrayOutput<Schema, Root, Dialect extends Target, Level extends Depth> =
  OptionalKeyword<Schema, "prefixItems" | "items"> extends never
    ? Schema extends { readonly prefixItems: infer Items extends readonly unknown[] }
      ? TupleOutput<Items, Get<Schema, "items">, Get<Schema, "minItems">, Root, Dialect, Level>
      : Schema extends { readonly items: infer Items }
        ? Items extends readonly unknown[]
          ? TupleOutput<
              Items,
              Get<Schema, "additionalItems">,
              Get<Schema, "minItems">,
              Root,
              Dialect,
              Level
            >
          : Infer<Items, Root, Dialect, Level>[]
        : unknown[]
    : unknown[];

type Minimum<Min> = [Min] extends [number]
  ? [`${Min}`] extends [`${bigint}`]
    ? Extract<`${Min}`, `-${string}`> extends never
      ? Min
      : 0
    : 0
  : 0;

type TupleOutput<
  Items extends readonly unknown[],
  Rest,
  Min,
  Root,
  Dialect extends Target,
  Level extends Depth,
> = number extends Items["length"]
  ? (Infer<Items[number], Root, Dialect, Level> | Infer<Rest, Root, Dialect, Level>)[]
  : [
      ...TuplePrefix<Items, Minimum<Min>, Root, Dialect, Level>,
      ...([Rest] extends [false] ? [] : Infer<Rest, Root, Dialect, Level>[]),
    ];

type TuplePrefix<
  Items extends readonly unknown[],
  Min,
  Root,
  Dialect extends Target,
  Level extends Depth,
  Required extends unknown[] = [],
  Optional extends unknown[] = [],
> = Items extends readonly [infer Head, ...infer Tail]
  ? Required["length"] extends Min
    ? TuplePrefix<
        Tail,
        Min,
        Root,
        Dialect,
        Level,
        Required,
        [...Optional, (Infer<Head, Root, Dialect, Level> | undefined)?]
      >
    : TuplePrefix<
        Tail,
        Min,
        Root,
        Dialect,
        Level,
        [...Required, Infer<Head, Root, Dialect, Level>],
        Optional
      >
  : [...Required, ...Optional];
