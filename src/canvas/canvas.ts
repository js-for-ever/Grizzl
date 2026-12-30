import { User } from "../user";
import { Lobby } from "../lobby/lobby";
import { Game } from "../game/game";
import { Handler } from "./handler";
import { Stroke } from "./stroke";
import { Registry } from "../registry";

export namespace Canvas
{
    export interface Options
    {
        lobby: Lobby<any>,
        history?: number,
    }
}

export class Canvas implements Registry.Module
{
    public static readonly Key = Handler.key;
    public static readonly Handler = Handler;

    public readonly lobby: Lobby<any>;

    public readonly limit: number;

    private _undo: Stroke.Item[] = [];
    private _redo: Stroke.Item[] = [];

    private active: boolean = false;

    public get strokes (): readonly Stroke.Item[]
    {
        return this._undo;
    }

    public get undoable (): boolean
    {
        return this._undo.length > 0;
    }

    public get redoable (): boolean
    {
        return this._redo.length > 0;
    }

    constructor ( options: Canvas.Options )
    {
        this.lobby = options.lobby;
        this.limit = options.history ?? Canvas.History;
    }

    public allowed ( user: User ): boolean
    {
        if ( !this.lobby.users.has( user.id ) ) return false;

        const game = this.game();
        return Boolean( game && game.drawing( user.id ) );
    }

    public draw ( user: User, path: Stroke.Path ): boolean
    {
        if ( !this.allowed( user ) ) return false;

        const points = path.points.map( ( point ) => ( { x: point.x, y: point.y } ) );
        const last = this._undo[ this._undo.length - 1 ];
        const dirty = !path.continued || this._redo.length > 0;

        if ( path.continued )
        {
            if ( !this.active || !last || last.color !== path.color || last.size !== path.size ) return false;

            const fresh = points.length > 2 ? points.slice( 2 ) : points;
            last.points.push( ...fresh );
        }
        else
        {
            this._undo.push
            (
                {
                    color: path.color,
                    size: path.size,
                    points,
                }
            );

            if ( this._undo.length > this.limit ) this._undo.shift();
        }

        this.active = !path.done;
        this._redo = [];
        this.lobby.channel.broadcast( user, "canvas:draw", path );

        if ( dirty ) this.state();

        return true;
    }

    public undo ( user: User ): boolean
    {
        if ( !this.allowed( user ) ) return false;

        const stroke = this._undo.pop();
        if ( !stroke ) return false;

        this.active = false;
        this._redo.push( stroke );
        if ( this._redo.length > this.limit ) this._redo.shift();

        this.sync();

        return true;
    }

    public redo ( user: User ): boolean
    {
        if ( !this.allowed( user ) ) return false;

        const stroke = this._redo.pop();
        if ( !stroke ) return false;

        this.active = false;
        this._undo.push( stroke );
        if ( this._undo.length > this.limit ) this._undo.shift();

        this.sync();

        return true;
    }

    public clear ( user?: User ): boolean
    {
        if ( user && !this.allowed( user ) ) return false;

        this.active = false;
        this._undo = [];
        this._redo = [];
        this.lobby.channel.emit( "canvas:cleared", {} );
        this.state();

        return true;
    }

    public state (): void
    {
        this.lobby.channel.emit
        (
            "canvas:state",
            {
                undoable: this.undoable,
                redoable: this.redoable,
            }
        );
    }

    public sync ( user?: User ): void
    {
        const payload =
        {
            strokes: this._undo,
            undoable: this.undoable,
            redoable: this.redoable,
        };

        if ( user ) this.lobby.channel.send( user, "canvas:sync", payload );
        else this.lobby.channel.emit( "canvas:sync", payload );
    }

    private game (): Game | undefined
    {
        return this.lobby.get( "game" );
    }

    public destroy (): void
    {
        this.active = false;
        this._undo = [];
        this._redo = [];
    }
}

export namespace Canvas
{
    export const History = 50;
}