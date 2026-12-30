import { Server, Socket } from "socket.io";
import { Channel } from "./channel";
import { Limiter } from "./limiter";
import { Sessions } from "./sessions";
import { User, UUID } from "../user";

export namespace Network
{
    export interface Options
    {
        io: Server,
        sessions: Sessions,
    }
}

export class Network
{
    public readonly io: Server;
    private readonly sessions: Sessions;

    private readonly limiter = new Limiter();
    private readonly channels = new Map<string, Channel>();

    constructor ( options: Network.Options )
    {
        this.io = options.io;
        this.sessions = options.sessions;
    }

    public add ( channel: Channel ): this
    {
        this.channels.set( channel.id, channel );

        return this;
    }

    public remove ( id: string ): void
    {
        this.channels.delete( id );
    }

    public get ( id: string ): Channel | undefined
    {
        return this.channels.get( id );
    }

    public socket ( id: UUID ): Socket | undefined
    {
        return this.io.sockets.sockets.get( id );
    }

    public listen (): void
    {
        this.io.on( "connection", ( socket: Socket ) => this.connect( socket ) );
    }

    private connect ( socket: Socket ): void
    {
        const raw = socket.handshake.auth?.username;
        const name = typeof raw === "string" && raw.trim().length > 0
            ? raw.trim().slice( 0, 24 )
            : `Spieler_${socket.id.slice( 0, 4 )}`;

        const user = new User( { name, socket: socket.id as UUID } );
        this.sessions.add( user );

        console.log( `[Network] + "${user.name}" (${user.id}) joined | Online: ${this.sessions.count}` );

        for ( const channel of this.channels.values() )
        {
            if ( channel.global )
            {
                channel.join( user );
                channel.connect( user, socket );
            }
        }

        socket.onAny( ( event: string, ...args: unknown[] ) => this.handle( socket, user, event, args ) );
        socket.on( "disconnect", () => this.disconnect( socket, user ) );
    }

    private resolve ( user: User, key: string, raw: unknown ): Channel | undefined
    {
        const candidate = typeof raw === "object" && raw !== null && "lobby" in raw
            ? ( raw as Record<string, unknown> ).lobby
            : undefined;

        if ( typeof candidate === "string" )
        {
            const target = this.channels.get( candidate );
            if ( target && target.handles( key ) )
            {
                if ( !target.has( user ) ) throw new Error( "NOT_IN_CHANNEL" );
                return target;
            }
        }

        for ( const channel of this.channels.values() )
        {
            if ( channel.has( user ) && channel.handles( key ) )
            {
                return channel;
            }
        }

        return undefined;
    }

    private async handle ( socket: Socket, user: User, event: string, args: unknown[] ): Promise<void>
    {
        const last = args[ args.length - 1 ];
        const ack = typeof last === "function"
            ? ( last as ( res: unknown ) => void )
            : undefined;

        const raw = typeof args[ 0 ] === "function" ? {} : ( args[ 0 ] ?? {} );
        const index = event.indexOf( ":" );
        if ( index === -1 ) return;

        const key = event.slice( 0, index );
        const name = event.slice( index + 1 );

        try
        {
            const channel = this.resolve( user, key, raw );
            if ( !channel ) throw new Error( "CHANNEL_NOT_FOUND" );

            const action = channel.action( key, name );
            if ( !action ) throw new Error( "UNKNOWN_ACTION" );

            if ( !this.limiter.allow( user.id, event, action.cooldown ) )
            {
                return ack?.( { ok: false, error: "RATE_LIMITED" } );
            }

            const data = await channel.execute( user, key, name, raw, socket );
            ack?.( { ok: true, data } );
        }
        catch ( err )
        {
            const error = err instanceof Error ? err.message : "UNKNOWN_ERROR";
            ack?.( { ok: false, error } );
        }
    }

    private disconnect ( socket: Socket, user: User ): void
    {
        for ( const channel of this.channels.values() )
        {
            if ( channel.has( user ) )
            {
                channel.disconnect( user, socket );
                channel.leave( user );
            }
        }

        this.limiter.clear( user.id );
        this.sessions.remove( user.id );

        console.log( `[Network] - "${user.name}" (${user.id}) left | Online: ${this.sessions.count}` );
    }
}