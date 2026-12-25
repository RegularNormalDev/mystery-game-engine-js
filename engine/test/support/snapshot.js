// A deep copy of a match or a sub turn, to check later that a rule did not
// change it. It is the copy of the Engine: frozen kinds are kept as they are.
import { copyOf } from "../../src/shared/copy.js";

export const snapshotOf = copyOf;
