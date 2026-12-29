// Ready-made client responses for guessing scenarios. They build test inputs
// only: whether a response is allowed is decided by the engine, and a valid
// one is taken from the moves the engine allows.
import { ResponseType } from "mystery-game-engine";
import type { PlayerView } from "mystery-game-engine";
import { entryAt } from "../shared/entry-at.ts";
import { ownValue } from "../shared/command-line/own-value.ts";
import { text } from "../shared/view/texts.ts";

/** The view of the player who responds. */
type Responder = Pick<PlayerView, "allowedMoves">;

/** The engine checks the move, so it can be anything. */
type ClientResponse = (player: Responder) => unknown;

// Global items are numbered from 1, so 0 is in no set.
const OUTSIDE_ITEM = 0;

const responseBuilders: Readonly<Record<string, ClientResponse>> = {
  valid: ({ allowedMoves }) => entryAt(allowedMoves ?? [], 0),
  skip: () => ({ type: ResponseType.Skip }),
  outside: () => ({ type: ResponseType.Show, item: OUTSIDE_ITEM }),
};

/** The response names a user can pass with --response. */
export const RESPONSE_NAMES = Object.keys(responseBuilders);

/**
 * The client's response for a scenario, by name.
 *
 * @example
 * clientResponseFor("valid")({ allowedMoves: [show4, show3] }); // show4
 *
 * @param responseName One of RESPONSE_NAMES.
 * @throws {Error} For an unknown name.
 */
export function clientResponseFor(responseName: string): ClientResponse {
  const builder = ownValue(responseBuilders, responseName);
  if (!builder) {
    throw new Error(
      text("errors.unknownResponse", {
        name: responseName,
        names: RESPONSE_NAMES.join(", "),
      }),
    );
  }
  return builder;
}
