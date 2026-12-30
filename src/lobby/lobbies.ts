import { Lobby } from "./lobby";
import { Network } from "../network/network";
import { Sessions } from "../network/sessions";
import { User, UUID } from "../user";
import { Channel } from "../network/channel";
import { Handler } from "./handler";
import { Game } from "../game/game";

export namespace Lobbies
{
    export interface Options
    {
        sessions: Sessions,
        network: Network,
    }

    export interface Summary
    {
        id: UUID,
        owner: string,
        count: number,
        cap: number,
        state: string,
    }
}

export class Lobbies<$Modules extends readonly Lobby.Constructor[] = Lobby.Modules>
{
    private readonly sessions: Sessions;
    private readonly network: Network;

    private readonly lobbies = new Map<UUID, Lobby<$Modules>>();
    private readonly members = new Map<UUID, UUID>();

    public readonly channel: Channel<this>;

    constructor ( options: Lobbies.Options )
    {
        this.sessions = options.sessions;
        this.network = options.network;

        this.channel = new Channel( { id: "global", network: this.network, target: this, global: true } )
            .register( Handler );
    }

    public list (): Lobbies.Summary[]
    {
        const result: Lobbies.Summary[] = [];

        for ( const lobby of this.lobbies.values() )
        {
            if ( lobby.visibility !== "public" ) continue;

            const game = lobby.get( "game" ) as Game | undefined;

            result.push
            (
                {
                    id: lobby.id,
                    owner: lobby.owner.name,
                    count: lobby.users.size,
                    cap: lobby.cap,
                    state: game?.state ?? "waiting",
                }
            );
        }

        return result;
    }

    public create ( owner: User ): Lobby<$Modules> | null
    {
        if ( this.members.has( owner.id ) ) return null;

        const lobby = new Lobby<$Modules>( { owner, network: this.network } );

        this.lobbies.set( lobby.id, lobby );
        this.members.set( owner.id, lobby.id );

        lobby.sync();

        return lobby;
    }

    public delete ( id: UUID ): void
    {
        const lobby = this.lobbies.get( id );
        if ( !lobby ) return;

        for ( const user of lobby.users.values() )
        {
            this.members.delete( user.id );
        }

        lobby.destroy();
        this.lobbies.delete( id );
    }

    public get ( id: UUID ): Lobby<$Modules> | undefined
    {
        return this.lobbies.get( id );
    }

    public find ( user: UUID ): Lobby<$Modules> | undefined
    {
        const id = this.members.get( user );
        return id ? this.lobbies.get( id ) : undefined;
    }

    public join ( user: User, id?: UUID ): Lobby<$Modules> | null
    {
        if ( this.members.has( user.id ) ) return null;

        let found: Lobby<$Modules> | undefined;

        if ( id ) found = this.lobbies.get( id );
        else
        {
            for ( const candidate of this.lobbies.values() )
            {
                if ( candidate.visibility === "public" && !candidate.full )
                {
                    found = candidate;
                    break;
                }
            }
        }

        if ( !found || !found.join( user ) ) return null;

        this.members.set( user.id, found.id );
        found.sync();

        return found;
    }

    public leave ( user: User, id?: UUID ): boolean
    {
        const target = id ?? this.members.get( user.id );
        if ( !target ) return false;

        const lobby = this.lobbies.get( target );
        if ( !lobby ) return false;

        const success = lobby.leave( user );
        if ( !success ) return false;

        this.members.delete( user.id );

        if ( lobby.empty ) this.delete( lobby.id );
        else lobby.sync();

        return true;
    }

    public kick ( actor: User, id: UUID, target: UUID ): boolean
    {
        const lobby = this.lobbies.get( id );
        if ( !lobby ) return false;

        if ( lobby.owner.id !== actor.id ) return false;
        if ( target === actor.id ) return false;

        const player = this.sessions.get( target );
        if ( !player ) return false;

        lobby.channel.send( player, "lobby:kicked", {} );

        return this.leave( player, id );
    }

    public modify ( actor: User, id: UUID, changes: Lobby.Modify ): boolean
    {
        const lobby = this.lobbies.get( id );
        if ( !lobby ) return false;

        if ( lobby.owner.id !== actor.id ) return false;
        if ( !lobby.modify( changes ) ) return false;

        lobby.sync();

        return true;
    }
}