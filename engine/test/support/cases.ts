/**
 * A table of cases, one row for each test. The names in the tuple say what
 * each column is.
 *
 * @example
 * const refused: Cases<[name: string, items: number[]]> = [["I1 none", []]];
 */
export type Cases<Row extends readonly unknown[]> = readonly Readonly<Row>[];
