import { assert } from '@quentinadam/assert';
import { ensure } from '@quentinadam/ensure';
import * as z from './mod.ts';

// Helper function to assert that a function throws, returning what it threw
function assertThrows(fn: () => void, messageIncludes?: string): unknown {
  let thrown: { error: unknown } | undefined;
  try {
    fn();
  } catch (error) {
    thrown = { error };
    if (messageIncludes) {
      assert(error instanceof Error);
      assert(error.message.includes(messageIncludes));
    }
  }
  assert(thrown !== undefined);
  return thrown.error;
}

/** Whether two types are the same, rather than merely assignable to one another. */
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false;

/** Fails type checking unless its type argument is `true`; it does nothing when run. */
function assertType<_ extends true>() {}

// Test inspectValue function
Deno.test('inspectValue returns correct type strings', () => {
  assert(z.inspectValue(undefined) === 'undefined');
  assert(z.inspectValue(null) === 'null');
  assert(z.inspectValue([]) === 'array of length 0');
  assert(z.inspectValue([1, 2, 3]) === 'array of length 3');
  assert(z.inspectValue({}) === 'object');
  assert(z.inspectValue({ a: 1, b: 2 }) === 'object with keys a, b');
  assert(z.inspectValue({ a: 1, b: 2, c: 3, d: 4 }) === 'object with keys a, b, c... 1 more key');
  assert(z.inspectValue({ a: 1, b: 2, c: 3, d: 4, e: 5 }) === 'object with keys a, b, c... 2 more keys');
  assert(z.inspectValue(new Date(0)) === 'instance of Date');
  assert(z.inspectValue('hello') === 'string "hello"');
  assert(z.inspectValue('x'.repeat(40)) === `string ${JSON.stringify('x'.repeat(32))}... 8 more characters`);
  assert(z.inspectValue('x'.repeat(33)) === `string ${JSON.stringify('x'.repeat(32))}... 1 more character`);
  assert(z.inspectValue(123) === 'number 123');
  assert(z.inspectValue(true) === 'boolean true');
  assert(z.inspectValue(BigInt(123)) === 'bigint 123');
});

// Test string schema
Deno.test('string schema validates strings', () => {
  const schema = z.string();

  assert(schema.parse('hello') === 'hello');
  assert(schema.parse('') === '');

  assertThrows(() => schema.parse(123), 'Expected string, got number');
  assertThrows(() => schema.parse(null), 'Expected string, got null');
  assertThrows(() => schema.parse(undefined), 'Expected string, got undefined');

  const safeResult = schema.safeParse('test');
  assert(safeResult.success === true);
  assert(safeResult.data === 'test');

  const failResult = schema.safeParse(123);
  assert(failResult.success === false);
  assert(failResult.message.includes('Expected string, got number'));
});

// Test number schema
Deno.test('number schema validates numbers', () => {
  const schema = z.number();

  assert(schema.parse(123) === 123);
  assert(schema.parse(0) === 0);
  assert(schema.parse(-123) === -123);
  assert(schema.parse(3.14) === 3.14);

  assertThrows(() => schema.parse('123'), 'Expected number, got string');
  assertThrows(() => schema.parse(null), 'Expected number, got null');
});

// Test boolean schema
Deno.test('boolean schema validates booleans', () => {
  const schema = z.boolean();

  assert(schema.parse(true) === true);
  assert(schema.parse(false) === false);

  assertThrows(() => schema.parse(1), 'Expected boolean, got number');
  assertThrows(() => schema.parse('true'), 'Expected boolean, got string');
});

// Test bigint schema
Deno.test('bigint schema validates bigints', () => {
  const schema = z.bigint();

  assert(schema.parse(BigInt(123)) === BigInt(123));
  assert(schema.parse(BigInt(0)) === BigInt(0));

  assertThrows(() => schema.parse(123), 'Expected bigint, got number');
  assertThrows(() => schema.parse('123'), 'Expected bigint, got string');
});

// Test null schema
Deno.test('null schema validates null', () => {
  const schema = z.null();

  assert(schema.parse(null) === null);

  assertThrows(() => schema.parse(undefined), 'Expected null, got undefined');
  assertThrows(() => schema.parse(0), 'Expected null, got number');
});

// Test undefined schema
Deno.test('undefined schema validates undefined', () => {
  const schema = z.undefined();

  assert(schema.parse(undefined) === undefined);

  assertThrows(() => schema.parse(null), 'Expected undefined, got null');
  assertThrows(() => schema.parse(0), 'Expected undefined, got number');
});

// Test literal schema
Deno.test('literal schema validates exact values', () => {
  const helloSchema = z.literal('hello');
  assert(helloSchema.parse('hello') === 'hello');
  assertThrows(() => helloSchema.parse('world'), 'Expected literal "hello"');

  const numberSchema = z.literal(42);
  assert(numberSchema.parse(42) === 42);
  assertThrows(() => numberSchema.parse(43), 'Expected literal 42');

  const boolSchema = z.literal(true);
  assert(boolSchema.parse(true) === true);
  assertThrows(() => boolSchema.parse(false), 'Expected literal true');

  // Test array of literals (enum-like)
  const enumSchema = z.literal(['red', 'green', 'blue']);
  assert(enumSchema.parse('red') === 'red');
  assert(enumSchema.parse('green') === 'green');
  assert(enumSchema.parse('blue') === 'blue');
  assertThrows(() => enumSchema.parse('yellow'));

  // Test readonly tuple of literals (as const)
  const COLORS = ['red', 'green', 'blue'] as const;
  const constEnumSchema = z.literal(COLORS);
  const color: 'red' | 'green' | 'blue' = constEnumSchema.parse('green');
  assert(color === 'green');
  assertThrows(() => constEnumSchema.parse('yellow'));
});

// Test array schema
Deno.test('array schema validates arrays', () => {
  const schema = z.array(z.number());

  assert(JSON.stringify(schema.parse([1, 2, 3])) === JSON.stringify([1, 2, 3]));
  assert(JSON.stringify(schema.parse([])) === JSON.stringify([]));

  assertThrows(() => schema.parse([1, '2', 3]), 'Expected number, got string');
  assertThrows(() => schema.parse('not an array'), 'Expected array, got string');
  assertThrows(() => schema.parse(null), 'Expected array, got null');
});

Deno.test('array schema exposes its element schema', () => {
  const element = z.string().transform((value) => value.length);
  const schema = z.array(element);

  assert(schema instanceof z.ArraySchema);
  assert(schema.element === element);
  assert(JSON.stringify(schema.parse(['a', 'abc'])) === JSON.stringify([1, 3]));
  assertThrows(() => schema.parse(['a', 2]), 'Expected string, got number 2 at [1]');
});

Deno.test('schema wrappers retain their input schemas', () => {
  const array = z.array(z.string());
  const optional = array.optional();
  const transformed = optional.transform((values) => values?.length ?? 0);
  const refined = transformed.refine((length) => length > 0, 'At least one value is required');
  const described = refined.describe('non-empty values');

  assert(optional.inner === array);
  assert(transformed.inner === optional);
  assert(refined.inner === transformed);
  assert(described.inner === refined);
  const input: z.ArraySchema<string> = described.inner.inner.inner.inner;
  assert(input === array);
  const standalone: string | undefined = z.optional(z.string()).parse('one');
  assert(standalone === 'one');
  assert(described.parse(['one', 'two']) === 2);
  assertThrows(() => described.parse([]), 'At least one value is required');
  assertThrows(() => described.parse(['one', 2]), 'Expected string, got number 2 at [1]');
});

// Test tuple schema
Deno.test('tuple schema validates tuples', () => {
  const schema = z.tuple([z.string(), z.number(), z.boolean()]);

  const result = schema.parse(['hello', 42, true]);
  assert(result[0] === 'hello');
  assert(result[1] === 42);
  assert(result[2] === true);

  assertThrows(() => schema.parse(['hello', 42]), 'Expected array of length 3, got array of length 2');
  assertThrows(() => schema.parse(['hello', '42', true]), 'Expected number, got string');
  assertThrows(() => schema.parse('not an array'), 'Expected array of length 3, got string');
});

// Test object schema
Deno.test('object schema validates objects', () => {
  const schema = z.object({
    name: z.string(),
    age: z.number(),
    isActive: z.boolean(),
  });

  const validData = { name: 'John', age: 30, isActive: true };
  const result = schema.parse(validData);
  assert(result.name === 'John');
  assert(result.age === 30);
  assert(result.isActive === true);

  // Extra properties are allowed
  const withExtra = { name: 'John', age: 30, isActive: true, extra: 'data' };
  const resultWithExtra = schema.parse(withExtra);
  assert(resultWithExtra.name === 'John');

  assertThrows(() => schema.parse({ name: 'John', age: '30', isActive: true }), 'Expected number, got string');
  assertThrows(() => schema.parse(null), 'Expected object, got null');
  assertThrows(() => schema.parse([]), 'Expected object, got array');
});

// Test strict object schema
Deno.test('strict object schema rejects extra properties', () => {
  const schema = z.strictObject({
    name: z.string(),
    age: z.number(),
  });

  const validData = { name: 'John', age: 30 };
  const result = schema.parse(validData);
  assert(result.name === 'John');
  assert(result.age === 30);

  assertThrows(() => schema.parse({ name: 'John', age: 30, extra: 'data' }), 'Unrecognized keys: extra');
});

// Test record schema
Deno.test('record schema validates records', () => {
  const schema = z.record(z.number());

  const validData = { a: 1, b: 2, c: 3 };
  const result = schema.parse(validData);
  assert(result.a === 1);
  assert(result.b === 2);
  assert(result.c === 3);

  assert(JSON.stringify(schema.parse({})) === JSON.stringify({}));

  assertThrows(() => schema.parse({ a: 1, b: '2' }), 'Expected number, got string');
  assertThrows(() => schema.parse(null), 'Expected object, got null');
});

// Test union schema
Deno.test('union schema validates multiple types', () => {
  const schema = z.union([z.string(), z.number()]);

  assert(schema.parse('hello') === 'hello');
  assert(schema.parse(123) === 123);

  assertThrows(() => schema.parse(true), 'Expected string | number, got boolean true');
  assertThrows(() => schema.parse(null), 'Expected string | number, got null');
});

// Test date schema
Deno.test('date schema validates Date instances', () => {
  const schema = z.date();

  const now = new Date();
  assert(schema.parse(now) === now);

  assertThrows(() => schema.parse('2023-01-01'), 'Expected instance of Date, got string');
  assertThrows(() => schema.parse(123456789), 'Expected instance of Date, got number');
});

// Test instanceof schema
Deno.test('instanceof schema validates class instances', () => {
  class CustomClass {
    value: number;
    constructor(value: number) {
      this.value = value;
    }
  }

  const schema = z.instanceof(CustomClass);

  const instance = new CustomClass(42);
  assert(schema.parse(instance) === instance);

  assertThrows(() => schema.parse({ value: 42 }), 'Expected instance of CustomClass, got object');
});

// Test unknown schema
Deno.test('unknown schema accepts any value', () => {
  const schema = z.unknown();

  assert(schema.parse('hello') === 'hello');
  assert(schema.parse(123) === 123);
  assert(schema.parse(null) === null);
  assert(schema.parse(undefined) === undefined);
  assert(JSON.stringify(schema.parse({ a: 1 })) === JSON.stringify({ a: 1 }));
});

// Test optional method
Deno.test('optional method makes schemas optional', () => {
  const schema = z.string().optional();

  assert(schema.parse('hello') === 'hello');
  assert(schema.parse(undefined) === undefined);

  assertThrows(() => schema.parse(null), 'Expected undefined | string, got null');
  assertThrows(() => schema.parse(123), 'Expected undefined | string, got number 123');
});

// Test nullable method
Deno.test('nullable method makes schemas nullable', () => {
  const schema = z.string().nullable();

  assert(schema.parse('hello') === 'hello');
  assert(schema.parse(null) === null);

  assertThrows(() => schema.parse(undefined), 'Expected null | string, got undefined');
  assertThrows(() => schema.parse(123), 'Expected null | string, got number 123');
});

// Test transform method
Deno.test('transform method transforms parsed values', () => {
  const schema = z.string().transform((s) => s.toUpperCase());

  assert(schema.parse('hello') === 'HELLO');
  assert(schema.parse('world') === 'WORLD');

  assertThrows(() => schema.parse(123), 'Expected string, got number');
});

// Test transform method with errors
Deno.test('transform method handles errors', () => {
  const schema = z.number().transform((n) => {
    if (n < 0) throw new Error('Number must be positive');
    return n * 2;
  });

  assert(schema.parse(5) === 10);
  assert(schema.parse(0) === 0);

  assertThrows(() => schema.parse(-5), 'Number must be positive');
});

// Test complex nested schemas
Deno.test('complex nested schemas work correctly', () => {
  const userSchema = z.object({
    id: z.number(),
    name: z.string(),
    email: z.string().optional(),
    roles: z.array(z.literal(['admin', 'user', 'guest'])),
    metadata: z.object({
      createdAt: z.date(),
      tags: z.array(z.string()),
    }),
  });

  const validUser = {
    id: 1,
    name: 'John Doe',
    roles: ['admin', 'user'],
    metadata: {
      createdAt: new Date(),
      tags: ['important', 'verified'],
    },
  };

  const result = userSchema.parse(validUser);
  assert(result.id === 1);
  assert(result.name === 'John Doe');
  assert(result.email === undefined);
  assert(result.roles.length === 2);
  assert(result.metadata.tags.length === 2);
});

// Test error paths
Deno.test('error paths are correctly reported', () => {
  const schema = z.object({
    user: z.object({
      name: z.string(),
      age: z.number(),
    }),
    items: z.array(z.object({
      id: z.number(),
      price: z.number(),
    })),
  });

  const invalidData = {
    user: {
      name: 'John',
      age: 'not a number',
    },
    items: [
      { id: 1, price: 10 },
      { id: 'two', price: 20 },
    ],
  };

  const result = schema.safeParse(invalidData);
  assert(result.success === false);
  assert(result.errors.length === 2);
  assert(ensure(result.errors[0]).path.join('/') === 'user/age');
  assert(ensure(result.errors[0]).message === 'Expected number, got string "not a number"');
  assert(ensure(result.errors[1]).path.join('/') === 'items/1/id');
  assert(ensure(result.errors[1]).message === 'Expected number, got string "two"');
});

// Test ObjectSchema shape property
Deno.test('ObjectSchema shape property exposes schema structure', () => {
  const schema = new z.ObjectSchema({
    name: z.string(),
    age: z.number(),
  });

  const shape = schema.shape;
  assert(shape.name instanceof z.Schema);
  assert(shape.age instanceof z.Schema);
  assert(shape.name.parse('test') === 'test');
  assert(shape.age.parse(25) === 25);
});

// Test lazy schema
Deno.test('lazy schema allows recursive schemas', () => {
  interface Category {
    name: string;
    subcategories: Category[];
  }

  const categorySchema: z.Schema<Category> = z.lazy(() =>
    z.object({
      name: z.string(),
      subcategories: z.array(categorySchema),
    })
  );

  const validData: Category = {
    name: 'Electronics',
    subcategories: [
      {
        name: 'Computers',
        subcategories: [
          {
            name: 'Laptops',
            subcategories: [],
          },
        ],
      },
      {
        name: 'Phones',
        subcategories: [],
      },
    ],
  };

  const result = categorySchema.parse(validData);
  assert(result.name === 'Electronics');
  assert(result.subcategories.length === 2);
  assert(ensure(result.subcategories[0]).name === 'Computers');
  assert(ensure(result.subcategories[1]).name === 'Phones');
  assert(ensure(result.subcategories[0]).subcategories.length === 1);
  assert(ensure(ensure(result.subcategories[0]).subcategories[0]).name === 'Laptops');

  assertThrows(() => categorySchema.parse({ name: 123, subcategories: [] }), 'Expected string, got number');
});

// Test lazy schema with mutual recursion
Deno.test('lazy schema handles mutual recursion', () => {
  interface Node {
    id: number;
    children: Edge[];
  }

  interface Edge {
    label: string;
    target: Node;
  }

  const nodeSchema: z.Schema<Node> = z.lazy(() =>
    z.object({
      id: z.number(),
      children: z.array(edgeSchema),
    })
  );

  const edgeSchema: z.Schema<Edge> = z.lazy(() =>
    z.object({
      label: z.string(),
      target: nodeSchema,
    })
  );

  const validData: Node = {
    id: 1,
    children: [
      {
        label: 'edge1',
        target: {
          id: 2,
          children: [
            {
              label: 'edge2',
              target: {
                id: 3,
                children: [],
              },
            },
          ],
        },
      },
    ],
  };

  const result = nodeSchema.parse(validData);
  assert(result.id === 1);
  assert(ensure(result.children[0]).label === 'edge1');
  assert(ensure(result.children[0]).target.id === 2);
});

// Test nullable function (creates nullable schemas)
Deno.test('nullable function creates nullable schemas', () => {
  const schema = z.nullable(z.string());

  assert(schema.parse('hello') === 'hello');
  assert(schema.parse(null) === null);

  assertThrows(() => schema.parse(undefined), 'Expected null | string, got undefined');
  assertThrows(() => schema.parse(123), 'Expected null | string, got number 123');

  // Test with other types
  const numberSchema = z.nullable(z.number());
  assert(numberSchema.parse(42) === 42);
  assert(numberSchema.parse(null) === null);
  assertThrows(() => numberSchema.parse('42'), 'Expected null | number, got string "42"');
});

// Test nullish function (creates nullable and optional schemas)
Deno.test('nullish function creates nullable and optional schemas', () => {
  const schema = z.nullish(z.string());

  assert(schema.parse('hello') === 'hello');
  assert(schema.parse(null) === null);
  assert(schema.parse(undefined) === undefined);

  assertThrows(() => schema.parse(123), 'Expected undefined | null | string, got number 123');
  assertThrows(() => schema.parse(true), 'Expected undefined | null | string, got boolean true');

  // Test with other types
  const objectSchema = z.nullish(z.object({ id: z.number() }));
  const objectResult = objectSchema.parse({ id: 1 });
  assert(objectResult !== null && objectResult !== undefined && objectResult.id === 1);
  assert(objectSchema.parse(null) === null);
  assert(objectSchema.parse(undefined) === undefined);
  assertThrows(() => objectSchema.parse({ id: '1' }), 'Expected number, got string');
});

// Test combining nullable/nullish with optional
Deno.test('combining nullable, nullish, and optional methods', () => {
  // nullable then optional
  const nullableOptional = z.string().nullable().optional();
  assert(nullableOptional.parse('hello') === 'hello');
  assert(nullableOptional.parse(null) === null);
  assert(nullableOptional.parse(undefined) === undefined);
  assertThrows(() => nullableOptional.parse(123), 'Expected undefined | null | string, got number 123');

  // optional then nullable
  const optionalNullable = z.string().optional().nullable();
  assert(optionalNullable.parse('hello') === 'hello');
  assert(optionalNullable.parse(null) === null);
  assert(optionalNullable.parse(undefined) === undefined);
  assertThrows(() => optionalNullable.parse(123), 'Expected null | undefined | string, got number 123');

  // Using nullish is equivalent to nullable().optional()
  const nullishSchema = z.nullish(z.string());
  const manualNullish = z.string().nullable().optional();

  // Both should accept the same values
  assert(nullishSchema.parse('test') === 'test');
  assert(manualNullish.parse('test') === 'test');
  assert(nullishSchema.parse(null) === null);
  assert(manualNullish.parse(null) === null);
  assert(nullishSchema.parse(undefined) === undefined);
  assert(manualNullish.parse(undefined) === undefined);
});

// Test lazy with transform
Deno.test('lazy schema works with transform', () => {
  const schema = z.lazy(() => z.string().transform((s) => s.toUpperCase()));

  assert(schema.parse('hello') === 'HELLO');
  assert(schema.parse('world') === 'WORLD');

  assertThrows(() => schema.parse(123), 'Expected string, got number');
});

// Test nullable with transform
Deno.test('nullable schema works with transform', () => {
  const schema = z.nullable(z.number().transform((n) => n * 2));

  assert(schema.parse(5) === 10);
  assert(schema.parse(null) === null);

  assertThrows(() => schema.parse('5'), 'Expected null | number, got string "5"');
});

// Test nullish with transform
Deno.test('nullish schema works with transform', () => {
  const schema = z.nullish(z.string().transform((s) => s.length));

  assert(schema.parse('hello') === 5);
  assert(schema.parse(null) === null);
  assert(schema.parse(undefined) === undefined);

  assertThrows(() => schema.parse(123), 'Expected undefined | null | string, got number 123');
});

// Test empty object validation
Deno.test('empty object schema', () => {
  const schema = z.object({});

  assert(JSON.stringify(schema.parse({})) === '{}');
  assert(JSON.stringify(schema.parse({ extra: 'ignored' })) === '{}');

  assertThrows(() => schema.parse(null), 'Expected object, got null');
  assertThrows(() => schema.parse([]), 'Expected object, got array');
});

// Test empty array validation
Deno.test('empty array validation', () => {
  const schema = z.array(z.string());

  assert(JSON.stringify(schema.parse([])) === '[]');
  const result = schema.safeParse([]);
  assert(result.success === true);
  assert(result.data.length === 0);
});

// Test deeply nested error paths
Deno.test('deeply nested error paths', () => {
  const schema = z.object({
    level1: z.object({
      level2: z.object({
        level3: z.object({
          value: z.number(),
        }),
      }),
    }),
  });

  const invalidData = {
    level1: {
      level2: {
        level3: {
          value: 'not a number',
        },
      },
    },
  };

  const result = schema.safeParse(invalidData);
  assert(result.success === false);
  assert(result.errors.length === 1);
  assert(ensure(result.errors[0]).path.join('/') === 'level1/level2/level3/value');
  assert(ensure(result.errors[0]).message === 'Expected number, got string "not a number"');
});

// Test multiple errors in the same object
Deno.test('multiple errors in same object', () => {
  const schema = z.object({
    name: z.string(),
    age: z.number(),
    email: z.string(),
    isActive: z.boolean(),
  });

  const invalidData = {
    name: 123,
    age: 'thirty',
    email: true,
    isActive: 'yes',
  };

  const result = schema.safeParse(invalidData);
  assert(result.success === false);
  assert(result.errors.length === 4);
  assert(ensure(result.errors[0]).path.join('/') === 'name');
  assert(ensure(result.errors[1]).path.join('/') === 'age');
  assert(ensure(result.errors[2]).path.join('/') === 'email');
  assert(ensure(result.errors[3]).path.join('/') === 'isActive');
});

// Test transform with complex operations
Deno.test('transform with complex operations', () => {
  const schema = z.object({
    firstName: z.string(),
    lastName: z.string(),
  }).transform((data) => ({
    fullName: `${data.firstName} ${data.lastName}`,
    initials: `${data.firstName[0]}${data.lastName[0]}`,
  }));

  const result = schema.parse({ firstName: 'John', lastName: 'Doe' });
  assert(result.fullName === 'John Doe');
  assert(result.initials === 'JD');
});

// Test union with more than 2 types
Deno.test('union with multiple types', () => {
  const schema = z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
  ]);

  assert(schema.parse('hello') === 'hello');
  assert(schema.parse(123) === 123);
  assert(schema.parse(true) === true);
  assert(schema.parse(null) === null);

  assertThrows(() => schema.parse(undefined), 'Expected string | number | boolean | null, got undefined');
  assertThrows(() => schema.parse([]), 'Expected string | number | boolean | null, got array');
});

// Test record with complex value types
Deno.test('record with complex value types', () => {
  const schema = z.record(z.object({
    count: z.number(),
    tags: z.array(z.string()),
  }));

  const data = {
    item1: { count: 5, tags: ['a', 'b'] },
    item2: { count: 3, tags: ['c'] },
  };

  const result = schema.parse(data);
  assert(ensure(result.item1).count === 5);
  assert(ensure(result.item1).tags.length === 2);
  assert(ensure(result.item2).count === 3);
});

// Test array of unions
Deno.test('array of unions', () => {
  const schema = z.array(z.union([z.string(), z.number()]));

  const result = schema.parse(['hello', 123, 'world', 456]);
  assert(result.length === 4);
  assert(result[0] === 'hello');
  assert(result[1] === 123);

  assertThrows(() => schema.parse(['hello', true]), 'Expected string | number, got boolean true at [1]');
});

// Test optional in objects
Deno.test('optional fields in objects', () => {
  const schema = z.object({
    required: z.string(),
    optional: z.string().optional(),
    nullable: z.string().nullable(),
    nullish: z.nullish(z.string()),
  });

  // All fields provided
  const full = schema.parse({
    required: 'yes',
    optional: 'maybe',
    nullable: 'null-ok',
    nullish: 'both-ok',
  });
  assert(full.required === 'yes');
  assert(full.optional === 'maybe');
  assert(full.nullable === 'null-ok');
  assert(full.nullish === 'both-ok');

  // Minimal valid object
  const minimal = schema.parse({
    required: 'yes',
    nullable: null,
    nullish: undefined,
  });
  assert(minimal.required === 'yes');
  assert(minimal.optional === undefined);
  assert(minimal.nullable === null);
  assert(minimal.nullish === undefined);

  // Missing required field
  assertThrows(() =>
    schema.parse({
      optional: 'maybe',
      nullable: null,
      nullish: null,
    }), 'Expected string, got nothing');
});

// Test that parse creates new objects (doesn't maintain referential equality)
Deno.test('parse creates new objects', () => {
  const schema = z.object({
    nested: z.object({
      value: z.number(),
    }),
  });

  const input = { nested: { value: 42 } };
  const result = schema.parse(input);

  // The parsed object should be a new object
  assert(result !== input);
  assert(result.nested !== input.nested);
});

// Test literal with different types
Deno.test('literal with various types', () => {
  // String literal
  const stringLiteral = z.literal('exact');
  assert(stringLiteral.parse('exact') === 'exact');
  assertThrows(() => stringLiteral.parse('EXACT'), 'Expected literal "exact"');

  // Number literal
  const zeroLiteral = z.literal(0);
  assert(zeroLiteral.parse(0) === 0);
  assertThrows(() => zeroLiteral.parse(false), 'Expected literal 0');

  // Boolean literal
  const falseLiteral = z.literal(false);
  assert(falseLiteral.parse(false) === false);
  assertThrows(() => falseLiteral.parse(0), 'Expected literal false');

  // Null literal
  const nullLiteral = z.literal(null);
  assert(nullLiteral.parse(null) === null);
  assertThrows(() => nullLiteral.parse(undefined), 'Expected literal null');

  // Undefined literal
  const undefinedLiteral = z.literal(undefined);
  assert(undefinedLiteral.parse(undefined) === undefined);
  assertThrows(() => undefinedLiteral.parse(null), 'Expected literal undefined');
});

// Test edge cases with transform errors
Deno.test('transform error handling edge cases', () => {
  const schema = z.string().transform((s) => {
    if (s === 'error') throw new Error('Custom error');
    if (s === 'throw') throw 'String error';
    if (s === 'number') throw 42;
    return s.toUpperCase();
  });

  assert(schema.parse('hello') === 'HELLO');

  const result1 = schema.safeParse('error');
  assert(result1.success === false);
  assert(result1.message.includes('Custom error'));

  const result2 = schema.safeParse('throw');
  assert(result2.success === false);
  assert(result2.message.includes('String error'));

  const result3 = schema.safeParse('number');
  assert(result3.success === false);
  assert(result3.message.includes('42'));
});

// Test that errors array is always populated on failure
Deno.test('safeParse always provides detailed errors', () => {
  const schema = z.object({
    a: z.string(),
    b: z.number(),
    c: z.object({
      d: z.boolean(),
    }),
  });

  // Test with completely invalid data
  const result = schema.safeParse('not an object');
  assert(result.success === false);
  assert(result.errors.length === 1);
  assert(ensure(result.errors[0]).path.length === 0); // Root level error
  assert(ensure(result.errors[0]).message === 'Expected object, got string "not an object"');

  // The message should summarize all errors
  assert(result.message === 'Expected object, got string "not an object"');
});

// Test discriminated union basic functionality
Deno.test('discriminated union schema validates by discriminator', () => {
  const circleSchema = z.object({
    kind: z.literal('circle'),
    radius: z.number(),
  });

  const squareSchema = z.object({
    kind: z.literal('square'),
    size: z.number(),
  });

  const shapeSchema = z.discriminatedUnion('kind', [circleSchema, squareSchema]);

  const circle = shapeSchema.parse({ kind: 'circle', radius: 10 });
  assert(circle.kind === 'circle');
  assert(circle.radius === 10);

  const square = shapeSchema.parse({ kind: 'square', size: 5 });
  assert(square.kind === 'square');
  assert(square.size === 5);

  // Extra fields should still be allowed because underlying object schemas are non-strict
  const circleWithExtra = shapeSchema.parse({ kind: 'circle', radius: 3, extra: 'ignored' });
  assert(circleWithExtra.kind === 'circle');
  assert(circleWithExtra.radius === 3);
});

// Test discriminated union rejects non-object values
Deno.test('discriminated union schema rejects non-objects', () => {
  const aSchema = z.object({
    type: z.literal('a'),
    value: z.number(),
  });

  const bSchema = z.object({
    type: z.literal('b'),
    flag: z.boolean(),
  });

  const unionSchema = z.discriminatedUnion('type', [aSchema, bSchema]);

  assertThrows(() => unionSchema.parse('not an object'), 'Expected object, got string "not an object"');
  assertThrows(() => unionSchema.parse(null), 'Expected object, got null');
  assertThrows(() => unionSchema.parse([]), 'Expected object, got array');
});

// Test discriminated union with invalid discriminator value
Deno.test('discriminated union schema reports invalid discriminator value', () => {
  const aSchema = z.object({
    type: z.literal('a'),
    value: z.number(),
  });

  const bSchema = z.object({
    type: z.literal('b'),
    flag: z.boolean(),
  });

  const unionSchema = z.discriminatedUnion('type', [aSchema, bSchema]);

  const invalidData = { type: 'c', value: 123 };

  const result = unionSchema.safeParse(invalidData);
  assert(result.success === false);
  assert(result.errors.length === 1);
  assert(ensure(result.errors[0]).path.join('/') === 'type');
  assert(ensure(result.errors[0]).message === 'Invalid discriminator value string "c"');

  assertThrows(() => unionSchema.parse(invalidData), 'Invalid discriminator value string "c"');
});

// Test discriminated union still validates inner schema fields
Deno.test('discriminated union schema validates inner fields of matched branch', () => {
  const circleSchema = z.object({
    kind: z.literal('circle'),
    radius: z.number(),
  });

  const squareSchema = z.object({
    kind: z.literal('square'),
    size: z.number(),
  });

  const shapeSchema = z.discriminatedUnion('kind', [circleSchema, squareSchema]);

  const invalidCircle = {
    kind: 'circle',
    radius: 'not a number',
  };

  const result = shapeSchema.safeParse(invalidCircle);
  assert(result.success === false);
  assert(result.errors.length === 1);
  assert(ensure(result.errors[0]).path.join('/') === 'radius');
  assert(ensure(result.errors[0]).message === 'Expected number, got string "not a number"');

  assertThrows(() => shapeSchema.parse(invalidCircle), 'Expected number, got string "not a number"');
});

// Test discriminated union ambiguous discriminator value
Deno.test('discriminated union schema reports ambiguous discriminator values', () => {
  const firstSchema = z.object({
    tag: z.literal('same'),
    value: z.number(),
  });

  const secondSchema = z.object({
    tag: z.literal('same'),
    other: z.string(),
  });

  const unionSchema = z.discriminatedUnion('tag', [firstSchema, secondSchema]);

  const ambiguousData = {
    tag: 'same',
    value: 1,
    other: 'two',
  };

  const result = unionSchema.safeParse(ambiguousData);
  assert(result.success === false);
  assert(result.errors.length === 1);
  assert(ensure(result.errors[0]).path.join('/') === 'tag');
  assert(ensure(result.errors[0]).message === 'Ambiguous discriminator value string "same"');

  assertThrows(() => unionSchema.parse(ambiguousData), 'Ambiguous discriminator value string "same"');
});

// Test record with a key schema of a bounded set of keys
Deno.test('record with bounded keys holds every one of them', () => {
  const schema = z.record(z.literal(['EUR', 'USD'] as const), z.number());

  const parsed = schema.parse({ EUR: 100, USD: 50 });
  // Every key the schema knows is there, so the result type has no optional members
  const usd: number = parsed.USD;
  assert(parsed.EUR === 100 && usd === 50);

  const missing = schema.safeParse({ EUR: 100 });
  assert(missing.success === false);
  assert(missing.message === 'Expected number, got nothing at USD');

  const unrecognized = schema.safeParse({ EUR: 100, USD: 50, GBP: 25 });
  assert(unrecognized.success === false);
  assert(unrecognized.message === 'Unrecognized keys: GBP');

  const badValue = schema.safeParse({ EUR: 'x', USD: 50 });
  assert(badValue.success === false);
  assert(badValue.message === 'Expected number, got string "x" at EUR');
});

// Test that an optional value schema lets a bounded key be left out
Deno.test('record with bounded keys accepts a missing key its value schema allows', () => {
  const schema = z.record(z.literal(['EUR', 'USD'] as const), z.number().optional());

  const parsed = schema.parse({ EUR: 100 });
  assert(parsed.EUR === 100);
  assert(parsed.USD === undefined);
});

// Test partialRecord
Deno.test('partialRecord checks its keys without requiring them', () => {
  const schema = z.partialRecord(z.literal(['EUR', 'USD'] as const), z.number());

  const parsed = schema.parse({ EUR: 100 });
  assert(parsed.EUR === 100);
  // A key of the right type need not be there, so the result is partial
  assert(parsed.USD === undefined);

  const badKey = schema.safeParse({ GBP: 1 });
  assert(badKey.success === false);
  assert(badKey.message === 'Invalid key: Expected literal "EUR" | literal "USD", got string "GBP" at GBP');

  const badValue = schema.safeParse({ EUR: 'x' });
  assert(badValue.success === false);
  assert(badValue.message === 'Expected number, got string "x" at EUR');
});

// Test that one argument means the same as a key schema that bounds nothing
Deno.test('record of one argument is record of string keys', () => {
  const oneArgument: z.Schema<Record<string, number>> = z.record(z.number());
  const stringKeys: z.Schema<Record<string, number>> = z.record(z.string(), z.number());

  const value = { a: 1, b: 2 };
  assert(JSON.stringify(oneArgument.parse(value)) === JSON.stringify(stringKeys.parse(value)));
  assert(JSON.stringify(oneArgument.parse({})) === JSON.stringify(stringKeys.parse({})));
});

// Test that a key schema of no fixed set of keys keeps the index signature
Deno.test('record with string keys is not partial', () => {
  const schema = z.record(z.string().transform((key) => key.toLowerCase()), z.string());

  const parsed = schema.parse({ 'Content-Type': 'application/json' });
  // A string key stands for any key, so the values are what they parsed to rather than possibly absent
  const values: string[] = Object.values(parsed);
  assert(values.length === 1);
  assert(parsed['content-type'] === 'application/json');
});

// Test that the key schema parses the key, rather than only checking it
Deno.test('record parses its keys through the key schema', () => {
  const schema = z.record(z.string().transform((key) => key.toUpperCase()), z.number());

  assert(JSON.stringify(schema.parse({ a: 1, b: 2 })) === '{"A":1,"B":2}');
});

// Test that collecting errors visits only what failed
Deno.test('a failing object parses the members that succeeded once', () => {
  let siblingRuns = 0;
  const sibling = z.string().transform((value) => {
    siblingRuns++;
    return value;
  });
  const schema = z.object({ good: sibling, bad: z.number(), alsoBad: z.number() });

  const result = schema.safeParse({ good: 'x', bad: 'y', alsoBad: 'z' });
  assert(result.success === false);
  assert(result.errors.length === 2);
  assert(siblingRuns === 1);
});

// Test that an absent property is told apart from one that is there and undefined
Deno.test('a missing property is reported as missing', () => {
  const schema = z.object({ name: z.string(), note: z.string().optional() });

  const missing = schema.safeParse({});
  assert(missing.success === false);
  assert(missing.message === 'Expected string, got nothing at name');

  const explicit = schema.safeParse({ name: undefined });
  assert(explicit.success === false);
  assert(explicit.message === 'Expected string, got undefined at name');

  // An optional member accepts an absent key, so it is not a failure at all
  assert(schema.parse({ name: 'John' }).name === 'John');
});

// Test that an optional member is left out rather than held as undefined
Deno.test('an optional member absent from the value is absent from the result', () => {
  const schema = z.object({ name: z.string(), note: z.string().optional(), tag: z.string().nullish() });

  const parsed = schema.parse({ name: 'John' });
  assert(JSON.stringify(Object.keys(parsed)) === '["name"]');
  assert(parsed.note === undefined);

  // The type says as much: the optional members may be left out of a value of it
  const typed: { name: string; note?: string; tag?: string | null } = parsed;
  assert(typed.name === 'John');

  // A member that is there keeps its value, and one given undefined is still left out
  assert(JSON.stringify(schema.parse({ name: 'John', note: 'hi' })) === '{"name":"John","note":"hi"}');
  assert(JSON.stringify(schema.parse({ name: 'John', note: undefined })) === '{"name":"John"}');
});

// Test that a member whose own type is undefined is kept, since nothing says it may be left out
Deno.test('a member that parses to undefined without being optional is kept', () => {
  const schema = z.object({ nothing: z.undefined() });

  const parsed = schema.parse({ nothing: undefined });
  assert(JSON.stringify(Object.keys(parsed)) === '["nothing"]');
});

// Test refine
Deno.test('refine checks a parsed value and states its own message', () => {
  const schema = z.string().refine((value) => value.length > 0, 'Name is required');

  assert(schema.parse('John') === 'John');

  const result = schema.safeParse('');
  assert(result.success === false);
  assert(result.errors.length === 1);
  assert(result.message === 'Name is required');

  const dateSchema = z.string().refine(
    (value) => /^\d{4}-\d{2}-\d{2}$/.test(value),
    (value) => `Invalid date: ${value}`,
  );
  const dateResult = dateSchema.safeParse('nope');
  assert(dateResult.success === false);
  assert(dateResult.message === 'Invalid date: nope');
});

// Test that a refinement failure is reported where the value it checked lives
Deno.test('refine reports at the path of the value it checked', () => {
  const schema = z.object({ name: z.string().refine((value) => value.length > 0, 'Name is required') });

  const result = schema.safeParse({ name: '' });
  assert(result.success === false);
  assert(ensure(result.errors[0]).path.join('/') === 'name');
  assert(result.message === 'Name is required at name');
});

// Test refine composing with transform
Deno.test('refine composes with transform', () => {
  const schema = z.string().transform((value) => value.trim()).refine((value) => value.length > 0, 'Name is required');

  assert(schema.parse('  John  ') === 'John');

  const result = schema.safeParse('   ');
  assert(result.success === false);
  assert(result.message === 'Name is required');
});

// Test how a refinement behaves as a union member
Deno.test('refine counts as the schema having applied', () => {
  const schema = z.union([z.string().refine((value) => value.length > 0, 'Name is required'), z.null()]);

  // The refinement applied and failed, so the union reports it rather than listing its members
  const refinedResult = schema.safeParse('');
  assert(refinedResult.success === false);
  assert(refinedResult.message === 'Name is required');

  // A value the schema does not accept is a mismatch, so the union lists its members as before
  const mismatchResult = schema.safeParse(1);
  assert(mismatchResult.success === false);
  assert(mismatchResult.message === 'Expected string | null, got number 1');
});

// Test fail
Deno.test('fail rejects the value with its own message', () => {
  const schema = z.string().transform((value) => {
    if (value.length > 3) {
      return value;
    }
    return z.fail(`Too short: ${value}`);
  });

  assert(schema.parse('long enough') === 'long enough');

  const result = schema.safeParse('ab');
  assert(result.success === false);
  assert(result.errors.length === 1);
  assert(result.message === 'Too short: ab');
});

// Test that a rejection is reported where the value it rejected sits
Deno.test('fail reports at the path of the value it rejected', () => {
  const schema = z.object({
    name: z.unknown().transform((value) => z.fail(`Never any good: ${z.inspectValue(value)}`)),
  });

  const result = schema.safeParse({ name: 'x' });
  assert(result.success === false);
  assert(result.message === 'Never any good: string "x" at name');
});

// Test that a parse inside a transform keeps the paths it failed at
Deno.test('a parse inside a transform keeps its own paths', () => {
  const inner = z.object({ inner: z.object({ id: z.string() }) });
  const schema = z.object({ outer: z.unknown().transform((value) => inner.parse(value)) });

  const result = schema.safeParse({ outer: { inner: { id: 1 } } });
  assert(result.success === false);
  assert(ensure(result.errors[0]).path.join('/') === 'outer/inner/id');
  assert(result.message === 'Expected string, got number 1 at outer.inner.id');
});

// Test that a fault of the schema's own is not reported as a failure of the value
Deno.test('a transform at fault is left to the caller', () => {
  const schema = z.string().transform((value) => (undefined as unknown as { x: string }).x + value);

  const thrown = assertThrows(() => schema.safeParse('a'));
  assert(thrown instanceof TypeError);
});

// Test that anything else thrown is still a rejection, as a library refusing the value throws
Deno.test('a transform still rejects by throwing', () => {
  const schema = z.string().transform((value) => {
    throw new RangeError(`Out of range: ${value}`);
  });

  const result = schema.safeParse('x');
  assert(result.success === false);
  assert(result.message === 'Out of range: x');
});

// Test path formatting
Deno.test('formatPath formats paths in JavaScript notation', () => {
  assert(z.formatPath([]) === '');
  assert(z.formatPath(['user']) === 'user');
  assert(z.formatPath(['user', 'addresses', 0, 'city']) === 'user.addresses[0].city');
  assert(z.formatPath(['headers', 'content-type']) === 'headers["content-type"]');
  assert(z.formatPath([0, 'id']) === '[0].id');
  assert(z.formatPath(['']) === '[""]');
  assert(z.formatPath(['0']) === '["0"]');
});

// Test error message formatting
Deno.test('error messages state the path in JavaScript notation', () => {
  const schema = z.object({ user: z.object({ addresses: z.array(z.object({ city: z.string() })) }) });

  const result = schema.safeParse({ user: { addresses: [{ city: 1 }] } });
  assert(result.success === false);
  assert(result.message === 'Expected string, got number 1 at user.addresses[0].city');

  const rootResult = z.string().safeParse(1);
  assert(rootResult.success === false);
  assert(rootResult.message === 'Expected string, got number 1');
});

// Test that several errors are listed one per line
Deno.test('several errors are listed one per line', () => {
  const result = z.object({ a: z.string(), b: z.number() }).safeParse({ a: 1, b: 'two' });
  assert(result.success === false);
  assert(
    result.message === [
      'Validation failed:',
      '- Expected string, got number 1 at a',
      '- Expected number, got string "two" at b',
    ].join('\n'),
  );
});

// Test ParseError
Deno.test('parse throws a ParseError carrying the errors', () => {
  const schema = z.object({ a: z.string() });

  const thrown = assertThrows(() => schema.parse({ a: 1 }));
  assert(thrown instanceof z.ParseError);
  assert(thrown instanceof Error);
  assert(thrown.name === 'ParseError');
  assert(thrown.message === 'Expected string, got number 1 at a');
  assert(thrown.errors.length === 1);
  assert(ensure(thrown.errors[0]).path.join('/') === 'a');
  assert(ensure(thrown.errors[0]).message === 'Expected string, got number 1');
});

// Test union summary error
Deno.test('union reports one error listing its members', () => {
  const result = z.union([z.string(), z.number(), z.object({ a: z.string() })]).safeParse(true);
  assert(result.success === false);
  assert(result.errors.length === 1);
  assert(ensure(result.errors[0]).path.length === 0);
  assert(result.message === 'Expected string | number | object, got boolean true');
});

// Test union reporting the errors of the only member the value could have been meant for
Deno.test('union reports the errors of its single applicable member', () => {
  const objectResult = z.union([z.object({ a: z.string() }), z.string()]).safeParse({ a: 1 });
  assert(objectResult.success === false);
  assert(objectResult.errors.length === 1);
  assert(ensure(objectResult.errors[0]).path.join('/') === 'a');
  assert(ensure(objectResult.errors[0]).message === 'Expected string, got number 1');
  assert(objectResult.message === 'Expected string, got number 1 at a');

  const transformSchema = z.union([
    z.date(),
    z.string().transform((value) => {
      assert(/^\d{4}-\d{2}-\d{2}$/.test(value), `Invalid date string: ${value}`);
      return new Date(value);
    }),
  ]);
  const transformResult = transformSchema.safeParse('not a date');
  assert(transformResult.success === false);
  assert(transformResult.errors.length === 1);
  assert(transformResult.message === 'Invalid date string: not a date');

  // Two members applied and failed inside, so neither set of errors is the one to report
  const ambiguousResult = z.union([z.object({ a: z.string() }), z.object({ b: z.string() })]).safeParse({});
  assert(ambiguousResult.success === false);
  assert(ambiguousResult.errors.length === 1);
  assert(ambiguousResult.message === 'Expected object, got object');
});

// Test describe
Deno.test('describe names what a schema accepts', () => {
  const schema = z.string().transform((value) => {
    assert(/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(value), 'Invalid IBAN');
    return value;
  }).describe('IBAN');

  assert(schema.description === 'IBAN');
  assert(schema.parse('DE02120300000000202051') === 'DE02120300000000202051');

  const ownResult = schema.safeParse(1);
  assert(ownResult.success === false);
  assert(ownResult.message === 'Expected IBAN, got number 1');

  const unionResult = z.union([schema, z.null()]).safeParse(1);
  assert(unionResult.success === false);
  assert(unionResult.message === 'Expected IBAN | null, got number 1');
});

// Test that a schema deferring to another does not report over its message
Deno.test('lazy schema reports the failure of the schema it defers to once', () => {
  type Tree = { value: number; children: Tree[] };
  const TreeSchema: z.Schema<Tree> = z.lazy(() => z.object({ value: z.number(), children: z.array(TreeSchema) }));

  const result = TreeSchema.safeParse(5);
  assert(result.success === false);
  assert(result.errors.length === 1);
  assert(result.message === 'Expected object, got number 5');
});

// Test that a transform does not report what its schema rejected twice
Deno.test('transform reports the failure of the schema it wraps once', () => {
  const result = z.object({ a: z.string() }).transform((value) => value).safeParse({ a: 1 });
  assert(result.success === false);
  assert(result.errors.length === 1);
  assert(result.message === 'Expected string, got number 1 at a');
});

// Test the types schemas parse values into
Deno.test('object schemas infer one object type', () => {
  const schema = z.object({ name: z.string(), age: z.number().optional(), email: z.string().nullish() });
  assertType<Equal<ReturnType<typeof schema.parse>, { name: string; age?: number; email?: string | null }>>();

  const strictSchema = z.strictObject({ name: z.string() });
  assertType<Equal<typeof strictSchema, z.ObjectSchema<{ name: z.Schema<string> }>>>();
  assert(strictSchema.shape.name.parse('John') === 'John');

  const unionSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('circle'), radius: z.number() }),
    z.object({ kind: z.literal('square'), size: z.number() }),
  ]);
  assertType<
    Equal<ReturnType<typeof unionSchema.parse>, { kind: 'circle'; radius: number } | { kind: 'square'; size: number }>
  >();
});

Deno.test('Infer names the type a schema parses a value into', () => {
  const UserSchema = z.object({ name: z.string(), tags: z.array(z.string()).optional() });
  assertType<Equal<z.Infer<typeof UserSchema>, { name: string; tags?: string[] }>>();
  assertType<Equal<z.Infer<typeof UserSchema>, ReturnType<typeof UserSchema.parse>>>();

  const DateSchema = z.string().transform((value) => new Date(value));
  assertType<Equal<z.Infer<typeof DateSchema>, Date>>();
  assertType<Equal<z.Infer<ReturnType<typeof z.nullish<number>>>, number | null | undefined>>();

  const user: z.Infer<typeof UserSchema> = UserSchema.parse({ name: 'John' });
  assert(user.name === 'John');
});

// Test deriving object schemas from one another
Deno.test('omit drops the members named', () => {
  const UserSchema = z.object({ id: z.string(), name: z.string(), createdAt: z.date() });
  const schema = UserSchema.omit(['id', 'createdAt']);
  assertType<Equal<typeof schema, z.ObjectSchema<{ name: z.Schema<string> }>>>();
  assertType<Equal<z.Infer<typeof schema>, { name: string }>>();

  const parsed = schema.parse({ name: 'John', createdAt: 'not a date' });
  assert(Object.keys(parsed).join() === 'name');
  assert(Object.keys(schema.shape).join() === 'name');
  // The schema omitted from is left as it was.
  assert(Object.keys(UserSchema.shape).join() === 'id,name,createdAt');
});

Deno.test('pick keeps only the members named, in the order of the shape', () => {
  const UserSchema = z.object({ id: z.string(), name: z.string(), email: z.string().optional() });
  const schema = UserSchema.pick(['email', 'id']);
  assertType<Equal<z.Infer<typeof schema>, { id: string; email?: string }>>();

  assert(Object.keys(schema.shape).join() === 'id,email');
  const parsed = schema.parse({ id: '1', name: 'ignored' });
  assert(Object.keys(parsed).join() === 'id');
  assertThrows(() => schema.parse({ name: 'John' }), 'Expected string, got nothing at id');
});

Deno.test('extend adds members and replaces those of the same name in place', () => {
  const BaseSchema = z.object({ id: z.string(), type: z.string(), amount: z.number() });
  const schema = BaseSchema.extend({ type: z.literal('fee'), feeId: z.string() });
  assertType<Equal<z.Infer<typeof schema>, { id: string; type: 'fee'; amount: number; feeId: string }>>();
  const spread = z.object({ ...BaseSchema.shape, type: z.literal('fee'), feeId: z.string() });
  assertType<Equal<z.Infer<typeof schema>, z.Infer<typeof spread>>>();

  assert(Object.keys(schema.shape).join() === 'id,type,amount,feeId');
  const parsed = schema.parse({ id: '1', type: 'fee', amount: 2, feeId: '3' });
  assert(parsed.type === 'fee' && parsed.feeId === '3');
  assertThrows(() => schema.parse({ id: '1', type: 'other', amount: 2, feeId: '3' }), 'Expected literal "fee"');
});

Deno.test('omit, pick and extend keep an object strict or not', () => {
  const StrictSchema = z.strictObject({ id: z.string(), name: z.string() });
  assertThrows(() => StrictSchema.omit(['id']).parse({ id: '1', name: 'John' }), 'Unrecognized keys: id');
  assertThrows(() => StrictSchema.pick(['name']).parse({ id: '1', name: 'John' }), 'Unrecognized keys: id');
  assertThrows(
    () => StrictSchema.extend({ age: z.number() }).parse({ id: '1', name: 'John', age: 1, x: 0 }),
    'Unrecognized keys: x',
  );
  assert(StrictSchema.extend({ age: z.number() }).parse({ id: '1', name: 'John', age: 1 }).age === 1);

  const LooseSchema = z.object({ id: z.string(), name: z.string() });
  assert(LooseSchema.omit(['id']).parse({ id: '1', name: 'John' }).name === 'John');
  assert(LooseSchema.extend({ age: z.number() }).parse({ id: '1', name: 'John', age: 1, x: 0 }).age === 1);
});

Deno.test('omit, pick and extend compose', () => {
  const schema = z.object({ a: z.string(), b: z.number(), c: z.boolean() }).omit(['a']).extend({ d: z.null() }).pick([
    'b',
    'd',
  ]);
  assertType<Equal<z.Infer<typeof schema>, { b: number; d: null }>>();
  const parsed = schema.parse({ a: 'x', b: 1, c: true, d: null });
  assert(Object.keys(parsed).join() === 'b,d');
});

Deno.test('omit and pick accept only the names of members', () => {
  const schema = z.object({ id: z.string() });
  // @ts-expect-error: the shape has no member `name`.
  schema.omit(['name']);
  // @ts-expect-error: the shape has no member `name`.
  schema.pick(['name']);
});

// Test reading members from other keys
Deno.test('rename reads members from other keys and keeps their names', () => {
  const BeneficiarySchema = z.object({
    id: z.string(),
    providerAccountHolderId: z.string(),
    providerCreatedAt: z.string(),
    providerUpdatedAt: z.string().optional(),
  });
  const schema = BeneficiarySchema.rename({
    providerAccountHolderId: 'holderId',
    providerCreatedAt: 'createdAt',
    providerUpdatedAt: 'updatedAt',
  });
  assertType<Equal<typeof schema, typeof BeneficiarySchema>>();

  const parsed = schema.parse({ id: '1', holderId: '2', createdAt: '2026-01-01', updatedAt: '2026-01-02' });
  assert(Object.keys(parsed).join() === 'id,providerAccountHolderId,providerCreatedAt,providerUpdatedAt');
  assert(parsed.providerAccountHolderId === '2' && parsed.providerUpdatedAt === '2026-01-02');
  assert(!('providerUpdatedAt' in schema.parse({ id: '1', holderId: '2', createdAt: '2026-01-01' })));
  // The members' own names are no longer read.
  assertThrows(() => schema.parse({ id: '1', providerAccountHolderId: '2', createdAt: '2026-01-01' }));
  // The schema renamed from is left as it was.
  assert(BeneficiarySchema.parse({ id: '1', providerAccountHolderId: '2', providerCreatedAt: 'x' }).id === '1');
});

Deno.test('rename reports errors at the keys read', () => {
  const schema = z.object({ providerAccountHolderId: z.string(), providerCreatedAt: z.string() }).rename({
    providerAccountHolderId: 'holderId',
    providerCreatedAt: 'created-at',
  });
  const result = schema.safeParse({ holderId: 1 });
  assert(result.success === false);
  assert(result.errors.map(({ path }) => path.join('/')).join() === 'holderId,created-at');
  assert(
    result.message ===
      'Validation failed:\n- Expected string, got number 1 at holderId\n- Expected string, got nothing at ["created-at"]',
  );
});

Deno.test('rename accepts only the names of members', () => {
  const schema = z.object({ id: z.string() });
  // @ts-expect-error: the shape has no member `name`.
  schema.rename({ name: 'fullName' });
});

Deno.test('a strict renamed object recognizes the keys read and no others', () => {
  const schema = z.strictObject({ providerCreatedAt: z.string() }).rename({ providerCreatedAt: 'createdAt' });
  assert(schema.parse({ createdAt: 'x' }).providerCreatedAt === 'x');
  assertThrows(() => schema.parse({ createdAt: 'x', providerCreatedAt: 'x' }), 'Unrecognized keys: providerCreatedAt');
});

Deno.test('rename again replaces the key a member is read from', () => {
  const schema = z.object({ a: z.string(), b: z.string() }).rename({ a: 'x', b: 'y' }).rename({ a: 'z' });
  const parsed = schema.parse({ z: '1', y: '2' });
  assert(parsed.a === '1' && parsed.b === '2');
  // A member renamed to its own name is read from it again.
  assert(schema.rename({ a: 'a' }).parse({ a: '1', y: '2' }).a === '1');
});

Deno.test('renames carry through omit, pick and extend', () => {
  const schema = z.strictObject({ id: z.string(), providerCreatedAt: z.string(), providerUpdatedAt: z.string() })
    .rename({ providerCreatedAt: 'createdAt', providerUpdatedAt: 'updatedAt' });

  const omitted = schema.omit(['providerUpdatedAt']);
  assert(omitted.parse({ id: '1', createdAt: 'x' }).providerCreatedAt === 'x');
  assertThrows(() => omitted.parse({ id: '1', createdAt: 'x', updatedAt: 'y' }), 'Unrecognized keys: updatedAt');

  assert(schema.pick(['providerCreatedAt']).parse({ createdAt: 'x' }).providerCreatedAt === 'x');

  const extended = schema.extend({
    providerCreatedAt: z.string().transform((value) => value.length),
    note: z.string(),
  });
  const parsed = extended.parse({ id: '1', createdAt: 'xyz', updatedAt: 'y', note: 'n' });
  assert(parsed.providerCreatedAt === 3 && parsed.note === 'n');

  const renamedAfter = schema.omit(['id']).extend({ total: z.number() }).rename({ total: 'sum' });
  assertType<
    Equal<z.Infer<typeof renamedAfter>, { providerCreatedAt: string; providerUpdatedAt: string; total: number }>
  >();
  assert(renamedAfter.parse({ createdAt: 'x', updatedAt: 'y', sum: 1 }).total === 1);
});

Deno.test('two members cannot be read from the same key', () => {
  const schema = z.object({ createdAt: z.string(), providerCreatedAt: z.string() });
  assertThrows(
    () => schema.rename({ providerCreatedAt: 'createdAt' }),
    'The members createdAt and providerCreatedAt are both read from the key createdAt.',
  );
  assertThrows(() => schema.rename({ createdAt: 'x', providerCreatedAt: 'x' }), 'both read from the key x');
  // Leaving the member out first frees its key.
  assert(
    schema.omit(['createdAt']).rename({ providerCreatedAt: 'createdAt' }).parse({ createdAt: 'x' })
      .providerCreatedAt === 'x',
  );
  // Swapping two members' keys reads each from the other's.
  const swapped = schema.rename({ createdAt: 'providerCreatedAt', providerCreatedAt: 'createdAt' }).parse({
    createdAt: 'a',
    providerCreatedAt: 'b',
  });
  assert(swapped.createdAt === 'b' && swapped.providerCreatedAt === 'a');
  // A member added under the key another member is read from collides with it too.
  const renamed = z.object({ providerCreatedAt: z.string() }).rename({ providerCreatedAt: 'createdAt' });
  assertThrows(() => renamed.extend({ createdAt: z.string() }), 'both read from the key createdAt');
});

Deno.test('discriminated union reads a renamed discriminator', () => {
  const unionSchema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('circle'), radius: z.number() }).rename({ kind: 'type' }),
    z.object({ kind: z.literal('square'), size: z.number() }).rename({ kind: 'type' }),
  ]);
  const parsed = unionSchema.parse({ type: 'square', size: 2 });
  assert(parsed.kind === 'square' && parsed.size === 2);

  const result = unionSchema.safeParse({ type: 'triangle' });
  assert(result.success === false);
  assert(result.message === 'Invalid discriminator value string "triangle" at type');

  assertThrows(
    () =>
      z.discriminatedUnion('kind', [
        z.object({ kind: z.literal('circle') }).rename({ kind: 'type' }),
        z.object({ kind: z.literal('square') }),
      ]),
    'The variants read the discriminator kind from different keys: type, kind.',
  );
});

Deno.test('strict object reports a key named like an Object.prototype property', () => {
  const schema = z.strictObject({ name: z.string() });
  assertThrows(() => schema.parse({ name: 'John', constructor: 1 }), 'Unrecognized keys: constructor');
});

// Test deriving discriminated unions
const AdjustmentBaseSchema = z.object({
  provider: z.literal(['a', 'b'] as const),
  id: z.string(),
  amount: z.number(),
  providerCreatedAt: z.string(),
  createdAt: z.string(),
});

const AdjustmentSchema = z.discriminatedUnion('type', [
  AdjustmentBaseSchema.extend({ type: z.literal(['fee', 'interest'] as const) }),
  AdjustmentBaseSchema.extend({ type: z.literal('deposit-fee'), providerDepositId: z.string() }),
  AdjustmentBaseSchema.extend({ type: z.literal('withdrawal-fee'), providerWithdrawalId: z.string() }),
]);

Deno.test('discriminated union of variants sharing a base infers the exact union', () => {
  assertType<
    Equal<
      z.Infer<typeof AdjustmentSchema>,
      | {
        provider: 'a' | 'b';
        id: string;
        amount: number;
        providerCreatedAt: string;
        createdAt: string;
        type: 'fee' | 'interest';
      }
      | {
        provider: 'a' | 'b';
        id: string;
        amount: number;
        providerCreatedAt: string;
        createdAt: string;
        type: 'deposit-fee';
        providerDepositId: string;
      }
      | {
        provider: 'a' | 'b';
        id: string;
        amount: number;
        providerCreatedAt: string;
        createdAt: string;
        type: 'withdrawal-fee';
        providerWithdrawalId: string;
      }
    >
  >();

  const base = { provider: 'a', id: '1', amount: 2, providerCreatedAt: 'p', createdAt: 'c' };
  const interest = AdjustmentSchema.parse({ ...base, type: 'interest' });
  assert(interest.type === 'interest');
  const depositFee = AdjustmentSchema.parse({ ...base, type: 'deposit-fee', providerDepositId: 'd' });
  assert(depositFee.type === 'deposit-fee' && depositFee.providerDepositId === 'd');
  assertThrows(
    () => AdjustmentSchema.parse({ ...base, type: 'deposit-fee' }),
    'Expected string, got nothing at providerDepositId',
  );
});

Deno.test('discriminated union reports a missing or unknown discriminator at its key', () => {
  const missing = AdjustmentSchema.safeParse({ id: '1' });
  assert(missing.success === false);
  assert(
    missing.message ===
      'Expected literal "fee" | literal "interest" | literal "deposit-fee" | literal "withdrawal-fee", got nothing at type',
  );
  assert(ensure(missing.errors[0]).path.join('/') === 'type');

  const unknown = AdjustmentSchema.safeParse({ type: 'refund' });
  assert(unknown.success === false);
  assert(unknown.message === 'Invalid discriminator value string "refund" at type');

  const renamed = AdjustmentSchema.rename({ type: 'kind' }).safeParse({ type: 'fee' });
  assert(renamed.success === false);
  assert(ensure(renamed.errors[0]).path.join('/') === 'kind');
});

Deno.test('omit and rename apply to every variant of a discriminated union', () => {
  const ServedAdjustmentSchema = AdjustmentSchema.omit(['provider', 'createdAt']).rename({
    providerCreatedAt: 'createdAt',
    providerDepositId: 'depositId',
  });
  assertType<
    Equal<
      z.Infer<typeof ServedAdjustmentSchema>,
      | { id: string; amount: number; providerCreatedAt: string; type: 'fee' | 'interest' }
      | { id: string; amount: number; providerCreatedAt: string; type: 'deposit-fee'; providerDepositId: string }
      | { id: string; amount: number; providerCreatedAt: string; type: 'withdrawal-fee'; providerWithdrawalId: string }
    >
  >();

  const parsed = ServedAdjustmentSchema.parse({
    type: 'deposit-fee',
    id: '1',
    amount: 2,
    createdAt: 'p',
    depositId: 'd',
  });
  assert(parsed.type === 'deposit-fee' && parsed.providerDepositId === 'd' && parsed.providerCreatedAt === 'p');
  assert(!('createdAt' in parsed) && !('provider' in parsed));
  const fee = ServedAdjustmentSchema.parse({ type: 'fee', id: '1', amount: 2, createdAt: 'p' });
  assert(fee.type === 'fee' && fee.providerCreatedAt === 'p');
});

Deno.test('pick keeps the discriminator in every variant of a discriminated union', () => {
  const schema = AdjustmentSchema.pick(['id', 'providerDepositId']);
  assertType<
    Equal<
      z.Infer<typeof schema>,
      | { type: 'fee' | 'interest'; id: string }
      | { type: 'deposit-fee'; id: string; providerDepositId: string }
      | { type: 'withdrawal-fee'; id: string }
    >
  >();
  const parsed = schema.parse({ type: 'deposit-fee', id: '1', providerDepositId: 'd', amount: 2 });
  assert(Object.keys(parsed).join() === 'id,type,providerDepositId');
  assert(Object.keys(schema.parse({ type: 'withdrawal-fee', id: '1' })).join() === 'id,type');
});

Deno.test('extend adds members to every variant of a discriminated union, but not the discriminator', () => {
  const schema = AdjustmentSchema.pick([]).extend({ note: z.string().optional() });
  assertType<
    Equal<
      z.Infer<typeof schema>,
      | { type: 'fee' | 'interest'; note?: string }
      | { type: 'deposit-fee'; note?: string }
      | { type: 'withdrawal-fee'; note?: string }
    >
  >();
  assert(schema.parse({ type: 'fee', note: 'n' }).note === 'n');
  assertThrows(() => {
    // @ts-expect-error: the discriminator cannot be replaced.
    AdjustmentSchema.extend({ type: z.string() });
  }, 'The discriminator type cannot be replaced by extend.');
  // @ts-expect-error: the discriminator cannot be omitted.
  AdjustmentSchema.omit(['type']);
  // @ts-expect-error: no variant has a member `nope`.
  AdjustmentSchema.rename({ nope: 'x' });
});

Deno.test('a discriminated union keeps its variants strict', () => {
  const schema = z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('a'), value: z.number(), createdAt: z.string() }),
    z.strictObject({ kind: z.literal('b'), createdAt: z.string() }),
  ]).omit(['createdAt']);
  assert(schema.parse({ kind: 'a', value: 1 }).kind === 'a');
  assertThrows(() => schema.parse({ kind: 'b', createdAt: 'x' }), 'Unrecognized keys: createdAt');
});

Deno.test('a discriminated union is a schema of its type written as a base and a union of variants', () => {
  type Adjustment =
    & { provider: 'a' | 'b'; id: string; amount: number; providerCreatedAt: string; createdAt: string }
    & (
      | { type: 'fee' | 'interest' }
      | { type: 'deposit-fee'; providerDepositId: string }
      | { type: 'withdrawal-fee'; providerWithdrawalId: string }
    );
  const schema: z.Schema<Adjustment> = AdjustmentSchema;
  assert(
    schema.parse({ provider: 'b', id: '1', amount: 2, providerCreatedAt: 'p', createdAt: 'c', type: 'fee' }).id === '1',
  );
});

Deno.test('discriminated union matches a variant whose discriminator may be absent', () => {
  const schema = z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('a').optional(), value: z.number() }),
    z.object({ kind: z.literal('b') }),
  ]);
  assert(schema.parse({ value: 1 }).kind === undefined);
});
