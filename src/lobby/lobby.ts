import { Chat } from "../chat/chat";
import { Canvas } from "../canvas/canvas";
import { Game } from "../game/game";
import { Handler } from "../network/action";
import { Channel } from "../network/channel";
import { Network } from "../network/network";
import { Registry } from "../registry";
import { User, UUID } from "../user";

export namespace Lobby
{
    export type Modules =
    [
        typeof Chat,
        typeof Canvas,
        typeof Game,
    ];

    export interface Constructor extends Registry.Constructor
    {
        readonly Handler: Handler<any, any>;
    }

    export interface Options
    {
        id?: UUID,
        owner: User,
        network: Network,
    }

    export interface Modify
    {
        cap?: number,
        visibility?: Visibility,
    }
}

export class Lobby<$Modules extends readonly Lobby.Constructor[] = Lobby.Modules>
    extends Registry<$Modules>
{
    public static readonly Key = "lobby" as const;

    public readonly id: UUID;

    public readonly channel: Channel<this>;

    private _users = new Map<UUID, User>();

    public get users (): ReadonlyMap<UUID, User>
    {
        return this._users;
    }

    public owner: User;

    private _visibility: Lobby.Visibility = "public";

    public get visibility (): Lobby.Visibility
    {
        return this._visibility;
    }

    private _cap: number = Lobby.Cap;

    public get cap (): number
    {
        return this._cap;
    }

    constructor ( { id, owner, network }: Lobby.Options )
    {
        super();

        this.owner = owner;
        this.id = id ?? crypto.randomUUID();
        this._users.set( this.owner.id, this.owner );

        this.channel = new Channel( { id: this.id, network, target: this } );
        this.channel.join( this.owner );

        this
            .set( new Chat( { channel: this.channel } ) as InstanceType<$Modules[ number ]> )
            .set( new Canvas( { lobby: this } ) as InstanceType<$Modules[ number ]> )
            .set( new Game( { lobby: this } ) as InstanceType<$Modules[ number ]> );
    }

    public get empty (): boolean
    {
        return this._users.size === 0;
    }

    public get full (): boolean
    {
        return this._users.size >= this._cap;
    }

    public join ( user: User ): boolean
    {
        if ( this.full || this._users.has( user.id ) ) return false;

        this._users.set( user.id, user );
        this.channel.join( user );

        return true;
    }

    public leave ( user: User ): boolean
    {
        if ( !this._users.has( user.id ) ) return false;

        this._users.delete( user.id );
        this.channel.leave( user );

        if ( this.owner.id === user.id && !this.empty )
        {
            this.owner = this._users.values().next().value!;
        }

        const game = this.get( "game" ) as Game | undefined;
        game?.leave?.( user );

        return true;
    }

    public modify ( { cap, visibility }: Lobby.Modify ): boolean
    {
        if ( cap !== undefined )
        {
            if ( cap < this._users.size || cap > Lobby.Cap ) return false;
            this._cap = cap;
        }

        if ( visibility !== undefined )
        {
            if ( !Lobby.Visibilities.includes( visibility ) ) return false;
            this._visibility = visibility;
        }

        return true;
    }

    public sync (): void
    {
        this.channel.emit
        (
            "lobby:updated",
            {
                id: this.id,
                owner: this.owner.id,
                cap: this._cap,
                visibility: this._visibility,
                users: Array.from( this._users.values() ),
            }
        );
    }

    public override set <$Module extends InstanceType<$Modules[ number ]>> ( module: $Module ): this
    {
        super.set( module );

        const type = ( module as Registry.Module ).constructor as Partial<Lobby.Constructor>;
        if ( type.Handler ) this.channel.register( type.Handler );

        return this;
    }

    public override destroy (): void
    {
        super.destroy();
        this.channel.destroy();
        this._users.clear();
    }
}

export namespace Lobby
{
    export const Cap = 10;

    export const Visibilities =
    [
        "public",
        "private"
    ] as const;

    export type Visibility = typeof Visibilities[ number ];
}