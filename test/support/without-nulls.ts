/**
 * The same data as another program can write it: every field that is null is
 * left out. A list keeps its places.
 */
export const withoutNulls = <T>(data: T): T =>
  JSON.parse(
    JSON.stringify(data, (_, value: unknown) =>
      value === null ? undefined : value,
    ),
  );
