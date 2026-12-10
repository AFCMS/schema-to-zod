---
name: maintain-zod-inference
description: Check for stable Zod v4 releases, review changes to fromJSONSchema, and update schema-to-zod's inferred output types and regression fixtures to match.
---

# Maintain Zod inference

1. Compare the locked Zod version in [pnpm-lock.yaml](../../../pnpm-lock.yaml) with the latest stable v4 from `pnpm view zod versions --json`. Use the release under review if one was specified. For a check-only request, report changes without editing.
2. Compare the two versions' [release notes](https://github.com/colinhacks/zod/releases), the shipped `src/v4/classic/from-json-schema.ts`, and `src/v4/core/json-schema.ts`. Check converter branch order, dialect and reference resolution, optional keys and tuple slots, passthrough keys, defaults, and output transformations. Prefer actual parse results over JSON Schema semantics where they differ.
3. Keep [the wrapper](../../../src/index.ts) a direct call to Zod. Update [the inference](../../../src/inference.ts) only where the new runtime or declarations warrant it. Add a runtime fixture and a compile-time assertion for every output change. If a static type cannot safely express all possible outputs, widen the affected portion rather than guessing.
4. Update the Zod peer and dev ranges in [package.json](../../../package.json) together and regenerate the lockfile. Keep the peer range within the converter behavior covered by tests; Zod treats this API as experimental. If the floor differs from the locked version, check the affected fixtures at both ends.
5. Run `pnpm typecheck`, `pnpm test --run --coverage`, `pnpm lint --type-check`, `pnpm format:check`, and `pnpm build`. Report the Zod version, changed inference or runtime behavior, and any remaining limitations.
