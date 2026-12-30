import { User, UUID } from "../user";
import { Payloads } from "./payloads";
import { Message } from "./message";
import type { Chat } from "./chat";
import type { Game } from "../game/game";
import { Lobby } from "../lobby/lobby";
import type { Handler as Contract } from "../network/action";

const key = "chat" as const;

export const Handler: Contract<Lobby<[ typeof Chat, typeof Game ]>, typeof key> =
{
    key,
    actions:
    {
        "send":
        {
            cooldown: 0.5,
            rules:
            {
                lobby: { type: "string", regex: UUID.Regex },
                content: { type: "string", regex: `^.{1,${Message.Max}}$` }
            },
            callback: ( lobby, user: User, payload: Payloads.Send ) =>
            {
                const chat = lobby.get( key );
                if ( !chat ) throw new Error( "CHAT_DISABLED" );

                const game = lobby.get( "game" ) as Game | undefined;
                if ( game?.guess( user, payload.content ) ) return;

                const message = chat.send
                (
                    {
                        sender: user,
                        content: payload.content,
                    }
                );

                if ( !message ) throw new Error( "CHAT_SEND_FAILED" );
            }
        }
    }
}