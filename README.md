# @quentinadam/zod

[![JSR][jsr-image]][jsr-url] [![NPM][npm-image]][npm-url] [![CI][ci-image]][ci-url]

A simple library to parse data, inspired by [https://zod.dev/](zod).

## Usage

```ts
import * as z from '@quentinadam/zod';

const data: unknown = { age: 30, name: 'John', email: 'john@example.com' };

const schema: z.Schema<{ age: number; name: string }> = z.object({ age: z.number(), name: z.string() });

const parsed: { age: number; name: string } = schema.parse(data);
```

`z.Infer` names the type a schema parses a value into, for a schema whose type is not written out:

```ts
const UserSchema = z.object({ name: z.string(), tags: z.array(z.string()).optional() });

type User = z.Infer<typeof UserSchema>; // { name: string; tags?: string[] }
```

`z.array(element)` returns an `ArraySchema` whose `element` is the schema used to parse each item:

```ts
const tags = z.array(z.string());
tags.element.parse('one');
```

An `ObjectSchema` derives other object schemas from its shape. `omit` leaves members out, `pick` keeps only those it
names, and `extend` adds members, each replacing a member of the same name in its place, as an object spread does. Each
returns a new schema, strict if the one it derives from is, and leaves that one as it was.

```ts
const TransferSchema = z.object({ id: z.string(), amount: z.number(), createdAt: z.date() });

TransferSchema.omit(['id', 'createdAt']); // { amount: number }
TransferSchema.pick(['id']); // { id: string }
TransferSchema.extend({ fee: z.number() }); // { id: string; amount: number; createdAt: Date; fee: number }
```

`rename` reads members from other keys of the value, for a value whose keys are not the names the parsed object should
have. The parsed object keeps the members' names, and errors are reported at the keys read.

```ts
const BeneficiarySchema = z.object({ providerAccountHolderId: z.string(), providerCreatedAt: z.string() }).rename({
  providerAccountHolderId: 'holderId',
  providerCreatedAt: 'createdAt',
});

BeneficiarySchema.parse({ holderId: '1', createdAt: '2026-01-01' });
// { providerAccountHolderId: '1', providerCreatedAt: '2026-01-01' }

BeneficiarySchema.parse({ holderId: 1, createdAt: '2026-01-01' });
// ParseError: Expected string, got number 1 at holderId
```

A strict object recognizes the keys it reads, so a renamed member's own name is an unrecognized key. `omit`, `pick` and
`extend` keep the keys members are read from, and a member that `extend` replaces is read from the key of the one it
replaces. Renaming a member again replaces its key.

`rename` and `extend` throw if two members would be read from the same key. That is almost always a mistake, such as
renaming a member to the key of one that should have been omitted first:

```ts
const RecordSchema = z.object({ createdAt: z.date(), providerCreatedAt: z.string() });

RecordSchema.rename({ providerCreatedAt: 'createdAt' });
// Error: The members createdAt and providerCreatedAt are both read from the key createdAt.

RecordSchema.omit(['createdAt']).rename({ providerCreatedAt: 'createdAt' }); // { providerCreatedAt: string }
```

Two members can still swap their keys.

`z.discriminatedUnion(discriminator, variants)` parses an object that is one of several object schemas, told apart by
the member `discriminator`. Its type is the union of the variants' objects, each with its own discriminator type, so
checking the discriminator narrows the parsed value. Variants that share members extend one base, and a variant may
stand for several discriminator values, as `fee` and `interest` do here:

```ts
const AdjustmentBaseSchema = z.object({ id: z.string(), amount: z.number(), createdAt: z.date() });

const AdjustmentSchema = z.discriminatedUnion('type', [
  AdjustmentBaseSchema.extend({ type: z.literal(['fee', 'interest'] as const) }),
  AdjustmentBaseSchema.extend({ type: z.literal('deposit-fee'), providerDepositId: z.string() }),
]);
// | { id: string; amount: number; createdAt: Date; type: 'fee' | 'interest' }
// | { id: string; amount: number; createdAt: Date; type: 'deposit-fee'; providerDepositId: string }
```

A missing discriminator, or one that no variant accepts, is reported at the discriminator's key:

```ts
AdjustmentSchema.parse({ id: '1' });
// ParseError: Expected literal "fee" | literal "interest" | literal "deposit-fee", got nothing at type

AdjustmentSchema.parse({ id: '1', type: 'refund' });
// ParseError: Invalid discriminator value string "refund" at type
```

`omit`, `pick`, `extend` and `rename` apply to every variant that has the members named. The discriminator stays in
every variant: `omit` and `extend` cannot name it, and `pick` keeps it without being asked to. Renaming it reads it from
another key in every variant.

```ts
AdjustmentSchema.omit(['createdAt']).rename({ providerDepositId: 'depositId' });
```

The variants of a discriminated union must all read the discriminator from the same key, or the union throws as it is
built.

`optional`, `transform`, `refine`, and `describe` retain the schema they wrap in `inner`. Following `inner` identifies
the input schema even when the outer schema produces a different type:

```ts
const tags = z.array(z.string()).transform((values) => new Set(values));
tags.inner.element.parse('one'); // string
tags.parse(['one']); // Set<string>
```

## Errors

`parse` throws a `ParseError`, whose `message` states the path of each failure in JavaScript notation and whose `errors`
give that path as an array, for a caller reporting failures against its own fields. `formatPath` renders such an array
the way the message does.

```ts
z.object({ user: z.object({ tags: z.array(z.string()) }) }).parse({ user: { tags: ['a', 2] } });
// ParseError: Expected string, got number 2 at user.tags[1]
```

A union reports a single error listing its members, unless exactly one member applied to the value and failed on its
contents — the errors of that member are then the ones reported.

```ts
z.union([z.string(), z.number()]).parse(true);
// ParseError: Expected string | number, got boolean true

z.union([z.object({ id: z.string() }), z.string()]).parse({ id: 1 });
// ParseError: Expected string, got number 1 at id
```

`refine` checks a parsed value and states its own message, rather than the schema's `Expected …, got …`. The message may
be built from the value, and is reported at the path of the value it checked.

```ts
const NameSchema = z.string().transform((value) => value.trim()).refine(
  (value) => value.length > 0,
  'Name is required',
);

z.object({ name: NameSchema }).parse({ name: '  ' });
// ParseError: Name is required at name
```

A schema that fails a refinement has applied to the value, so a union reports the refinement rather than listing its
members.

A schema rejects a value by throwing, and `fail` says so where a value cannot be converted rather than checked:

```ts
const UrlSchema = z.string().transform((value) => {
  try {
    return new URL(value);
  } catch {
    return z.fail(`Invalid URL: ${value}`);
  }
});
```

A `TypeError` or a `ReferenceError` is left to the caller instead. Those say the schema is at fault rather than the
value, and reporting them as invalid input hides the bug behind a message about the input. Anything else a transform
throws is a rejection, so a library refusing a value keeps working as it did. A `parse` that fails inside a transform
keeps its own paths, under the path of the transform.

`describe` names a schema in its own message and where a union lists its members, for schemas whose own name says
nothing.

```ts
const IbanSchema = z.string().transform((value) => parseIban(value)).describe('IBAN');

IbanSchema.parse(1);
// ParseError: Expected IBAN, got number 1

z.union([IbanSchema, z.null()]).parse(1);
// ParseError: Expected IBAN | null, got number 1
```

Parsing succeeds in a single pass that records nothing; a value that fails is parsed again to collect every error with
its path. A `transform` may therefore run several times for a value that fails to parse, so keep it free of side
effects.

[ci-image]: https://img.shields.io/github/actions/workflow/status/quentinadam/deno-zod/ci.yml?branch=main&logo=github&style=flat-square
[ci-url]: https://github.com/quentinadam/deno-zod/actions/workflows/ci.yml
[npm-image]: https://img.shields.io/npm/v/@quentinadam/zod.svg?style=flat-square
[npm-url]: https://npmjs.org/package/@quentinadam/zod
[jsr-image]: https://jsr.io/badges/@quentinadam/zod?style=flat-square
[jsr-url]: https://jsr.io/@quentinadam/zod
