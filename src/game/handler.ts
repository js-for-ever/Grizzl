import { User, UUID } from "../user";
import { Payloads } from "./payloads";
import type { Game } from "./game";
import { Lobby } from "../lobby/lobby";
import type { Handler as Contract } from "../network/action";

const key = "game" as const;

export const Handler: Contract<Lobby<[ typeof Game ]>, typeof key> =
{
    key,
    actions:
    {
        "start":
        {
            cooldown: 1,
            rules:
            {
                lobby: { type: "string", regex: UUID.Regex },
            },
            callback: ( lobby, user: User ) =>
            {
                const game = lobby.get( key );
                if ( !game ) throw new Error( "GAME_DISABLED" );

                if ( !game.start( user ) ) throw new Error( "GAME_START_FORBIDDEN" );
            }
        },
        "choose":
        {
            cooldown: 0.3,
            rules:
            {
                lobby: { type: "string", regex: UUID.Regex },
                word: { type: "string", regex: "^[A-Za-zÄÖÜäöüß -]{2,32}$" },
            },
            callback: ( lobby, user: User, payload: Payloads.Choose ) =>
            {
                const game = lobby.get( key );
                if ( !game ) throw new Error( "GAME_DISABLED" );

                if ( !game.choose( user, payload.word ) ) throw new Error( "INVALID_WORD_CHOICE" );
            }
        }
    }
}