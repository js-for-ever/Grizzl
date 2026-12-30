import { User, UUID } from "../user";
import type { Lobbies } from "./lobbies";
import { Lobby } from "./lobby";
import type { Handler as Contract } from "../network/action";

const key = "lobby" as const;

export const Handler: Contract<Lobbies, typeof key> =
{
    key,
    actions:
    {
        "list":
        {
            cooldown: 0.5,
            rules: {},
            callback: ( lobbies ) =>
            {
                return { lobbies: lobbies.list() };
            }
        },
        "create":
        {
            cooldown: 1,
            rules: {},
            callback: ( lobbies, user: User ) =>
            {
                const lobby = lobbies.create( user );
                if ( !lobby ) throw new Error( "LOBBY_CREATE_FAILED" );

                return { lobby: lobby.id };
            }
        },
        "join":
        {
            cooldown: 0.5,
            rules:
            {
                lobby: { type: "string", regex: UUID.Regex, optional: true },
            },
            callback: ( lobbies, user: User, payload: { lobby?: UUID } ) =>
            {
                const lobby = lobbies.join( user, payload.lobby );
                if ( !lobby ) throw new Error( "LOBBY_JOIN_FAILED" );

                return { lobby: lobby.id };
            }
        },
        "leave":
        {
            cooldown: 0.5,
            rules:
            {
                lobby: { type: "string", regex: UUID.Regex, optional: true },
            },
            callback: ( lobbies, user: User, payload: { lobby?: UUID } ) =>
            {
                if ( !lobbies.leave( user, payload.lobby ) ) throw new Error( "LOBBY_LEAVE_FAILED" );
            }
        },
        "kick":
        {
            cooldown: 0.5,
            rules:
            {
                lobby: { type: "string", regex: UUID.Regex },
                target: { type: "string", regex: UUID.Regex },
            },
            callback: ( lobbies, user: User, payload: { lobby: UUID, target: UUID } ) =>
            {
                if ( !lobbies.kick( user, payload.lobby, payload.target ) ) throw new Error( "LOBBY_KICK_FAILED" );
            }
        },
        "modify":
        {
            cooldown: 0.5,
            rules:
            {
                lobby: { type: "string", regex: UUID.Regex },
                cap: { type: "number", min: 2, max: Lobby.Cap, optional: true },
                visibility: { type: "string", optional: true },
            },
            callback: ( lobbies, user: User, payload: { lobby: UUID } & Lobby.Modify ) =>
            {
                if ( !lobbies.modify( user, payload.lobby, { cap: payload.cap, visibility: payload.visibility } ) )
                {
                    throw new Error( "LOBBY_MODIFY_FAILED" );
                }
            }
        }
    },
    disconnect: ( lobbies, user: User ) =>
    {
        lobbies.leave( user );
    }
}