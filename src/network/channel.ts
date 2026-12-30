import { Socket } from "socket.io";
import { Action, Handler } from "./action";
import { Network } from "./network";
import { Sanitizer } from "./sanitizer";
import { User, UUID } from "../user";

export namespace Channel
{
    export interface Options<$Target>
    {
        id?: string,
        network: Network,
        target: $Target,
        global?: boolean,
    }
}

export class Channel<$Target = any>
{
    public readonly id: string;
    public readonly target: $Target;
    public readonly global: boolean;

    private readonly network: Network;
    private readonly handlers = new Map<string, Handler<$Target>>();
    private readonly members = new Map<UUID, User>();

    constructor ( options: Channel.Options<$Target> )
    {
        this.id = options.id ?? crypto.randomUUID();
        this.network = options.network;
        this.target = options.target;
        this.global = options.global ?? false;

        this.network.add( this );
    }

    public register ( ...handlers: Handler<$Target>[] ): this
    {
        for ( const handler of handlers )
        {
            this.handlers.set( handler.key, handler );
        }

        return this;
    }

    public handles ( key: string ): boolean
    {
        return this.handlers.has( key );
    }

    public action ( key: string, name: string ): Action<$Target> | undefined
    {
        return this.handlers.get( key )?.actions[ name ];
    }

    public async execute ( user: User, key: string, name: string, raw: unknown, socket: Socket ): Promise<unknown>
    {
        const action = this.action( key, name );
        if ( !action ) throw new Error( "UNKNOWN_ACTION" );

        const clean = action.rules ? Sanitizer.sanitize( raw, action.rules ) : raw;
        return await action.callback( this.target, user, clean, socket );
    }

    public join ( user: User ): void
    {
        this.members.set( user.id, user );
        this.network.socket( user.socket )?.join( this.id );
    }

    public leave ( user: User ): void
    {
        this.members.delete( user.id );
        this.network.socket( user.socket )?.leave( this.id );
    }

    public kick ( user: User ): void
    {
        this.leave( user );
    }

    public has ( user: User ): boolean
    {
        return this.members.has( user.id );
    }

    public emit ( event: string, payload: unknown ): void
    {
        this.network.io.to( this.id ).emit( event, payload );
    }

    public send ( user: User, event: string, payload: unknown ): void
    {
        this.network.io.to( user.socket ).emit( event, payload );
    }

    public broadcast ( except: User, event: string, payload: unknown ): void
    {
        this.network.io.to( this.id ).except( except.socket ).emit( event, payload );
    }

    public connect ( user: User, socket: Socket ): void
    {
        for ( const handler of this.handlers.values() )
        {
            handler.connect?.( this.target, user, socket );
        }
    }

    public disconnect ( user: User, socket: Socket ): void
    {
        for ( const handler of this.handlers.values() )
        {
            handler.disconnect?.( this.target, user, socket );
        }
    }

    public destroy (): void
    {
        for ( const user of this.members.values() )
        {
            this.network.socket( user.socket )?.leave( this.id );
        }

        this.members.clear();
        this.handlers.clear();
        this.network.remove( this.id );
    }
}