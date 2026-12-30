import { User, UUID } from "../user";
import { Lobby } from "../lobby/lobby";
import { Chat } from "../chat/chat";
import { Handler } from "./handler";
import { Words } from "./words";
import { Registry } from "../registry";

export namespace Game
{
    export interface Options
    {
        lobby: Lobby<any>,
        rounds?: number,
    }

    export interface Score
    {
        id: UUID,
        name: string,
        score: number,
    }
}

export class Game implements Registry.Module
{
    public static readonly Key = Handler.key;
    public static readonly Handler = Handler;

    public readonly lobby: Lobby<any>;

    public readonly rounds: number;

    private timer: NodeJS.Timeout | null = null;

    private _state: Game.State = "waiting";

    public get state (): Game.State
    {
        return this._state;
    }

    private _round: number = 0;

    public get round (): number
    {
        return this._round;
    }

    private _drawer: User | null = null;

    public get drawer (): User | null
    {
        return this._drawer;
    }

    private _word: string | null = null;

    public get word (): string | null
    {
        return this._word;
    }

    private _choices: string[] = [];

    public get choices (): readonly string[]
    {
        return this._choices;
    }

    private _deadline: number = 0;

    public get deadline (): number
    {
        return this._deadline;
    }

    private used = new Set<string>();

    private guessed = new Set<UUID>();

    private scores = new Map<UUID, number>();

    private order: UUID[] = [];

    private index: number = -1;

    constructor ( options: Game.Options )
    {
        this.lobby = options.lobby;
        this.rounds = options.rounds ?? Game.Rounds;
    }

    public get hint (): string
    {
        return this._word ? Words.mask( this._word ) : "";
    }

    public drawing ( user: UUID ): boolean
    {
        return this._state === "drawing" && this._drawer?.id === user;
    }

    public start ( user: User ): boolean
    {
        if ( this.lobby.owner.id !== user.id ) return false;
        if ( this._state !== "waiting" ) return false;

        this.scores.clear();
        this.ensure();
        this.advance();

        return true;
    }

    public choose ( user: User, word: string ): boolean
    {
        if ( this._state !== "choosing" ) return false;
        if ( this._drawer?.id !== user.id ) return false;
        if ( !this._choices.includes( word ) ) return false;

        this._word = word;
        this.used.add( word );
        this.guessed.clear();
        this._choices = [];
        this._state = "drawing";
        this._deadline = Date.now() + Game.Duration.Round * 1000;

        this.canvas()?.clear?.();
        this.chat()?.send( { content: `${user.name} is drawing now!`, type: "info" } );

        this.schedule( Game.Duration.Round, () => this.finish() );
        this.lobby.channel.send( user, "game:word", { word: this._word } );
        this.sync();

        return true;
    }

    public guess ( user: User, text: string ): boolean
    {
        if ( this._state !== "drawing" || !this._word ) return false;

        if ( this._drawer?.id === user.id )
        {
            this.chat()?.send
            (
                {
                    type: "alert",
                    receiver: user,
                    content: "You cannot chat while drawing.",
                }
            );

            return true;
        }

        const clean = text.trim().toLowerCase();
        const target = this._word.trim().toLowerCase();

        if ( this.guessed.has( user.id ) )
        {
            return clean === target;
        }

        if ( clean === target )
        {
            this.ensure();
            this.guessed.add( user.id );

            const remaining = Math.max( 0, this._deadline - Date.now() );
            const ratio = Math.min( 1, remaining / ( Game.Duration.Round * 1000 ) );
            const points = Math.round( Game.Points.Base + Game.Points.Speed * ratio );

            this.scores.set( user.id, ( this.scores.get( user.id ) ?? 0 ) + points );

            if ( this._drawer )
            {
                const bonus = Math.round( Game.Points.Drawer + Game.Points.Assist * ratio );
                this.scores.set( this._drawer.id, ( this.scores.get( this._drawer.id ) ?? 0 ) + bonus );
            }

            this.lobby.channel.send( user, "game:guessed", { word: this._word, points } );
            this.chat()?.send( { type: "correct", content: `${user.name} guessed the word! (+${points})` } );

            const guessers = Math.max( 1, this.lobby.users.size - 1 );
            if ( this.guessed.size >= guessers )
            {
                this.finish();
            }
            else
            {
                this.sync();
            }

            return true;
        }

        if ( this.close( clean, target ) )
        {
            this.chat()?.send
            (
                {
                    type: "close",
                    receiver: user,
                    content: `'${text.trim()}' is close!`,
                }
            );

            return true;
        }

        return false;
    }

    public leave ( user: User ): void
    {
        this.guessed.delete( user.id );
        this.scores.delete( user.id );

        if ( this._state === "waiting" )
        {
            this.sync();
            return;
        }

        if ( this.lobby.users.size < 2 )
        {
            this.canvas()?.clear?.();
            this.reset();
            this.sync();
            return;
        }

        if ( this._drawer?.id === user.id )
        {
            this.chat()?.send( { content: `${user.name} left the game.`, type: "close" } );
            this.advance();
            return;
        }

        if ( this._state === "drawing" && this.guessed.size >= this.lobby.users.size - 1 )
        {
            this.finish();
            return;
        }

        this.sync();
    }

    private ensure (): void
    {
        for ( const id of this.lobby.users.keys() )
        {
            if ( !this.scores.has( id ) ) this.scores.set( id, 0 );
        }

        for ( const id of this.scores.keys() )
        {
            if ( !this.lobby.users.has( id ) ) this.scores.delete( id );
        }
    }

    private ranking (): Game.Score[]
    {
        this.ensure();

        const list: Game.Score[] = [];

        for ( const [ id, user ] of this.lobby.users )
        {
            list.push
            (
                {
                    id,
                    name: user.name,
                    score: this.scores.get( id ) ?? 0,
                }
            );
        }

        list.sort( ( a, b ) => b.score - a.score );

        return list;
    }

    private close ( guess: string, word: string ): boolean
    {
        if ( word.length < 4 ) return false;
        if ( Math.abs( guess.length - word.length ) > 1 ) return false;

        const a = guess.length;
        const b = word.length;
        const row: number[] = Array.from( { length: b + 1 }, ( _, i ) => i );

        for ( let i = 1; i <= a; i++ )
        {
            let previous = i - 1;
            row[ 0 ] = i;

            for ( let j = 1; j <= b; j++ )
            {
                const current = row[ j ];
                const cost = guess[ i - 1 ] === word[ j - 1 ] ? 0 : 1;
                row[ j ] = Math.min( row[ j ] + 1, row[ j - 1 ] + 1, previous + cost );
                previous = current;
            }
        }

        return row[ b ] === 1;
    }

    private advance (): void
    {
        this.canvas()?.clear?.();
        this.guessed.clear();

        if ( !this.turn() || !this._drawer )
        {
            this.clear();
            this.sync();
            return;
        }

        const drawer = this._drawer;

        this.chat()?.send( { content: `${drawer.name} is choosing a word!`, type: "info" } );

        this.lobby.channel.send
        (
            drawer,
            "game:choices",
            {
                choices: this._choices,
                deadline: this._deadline,
            }
        );

        this.schedule
        (
            Game.Duration.Choose,
            () =>
            {
                const fallback = this._choices[ 0 ];
                if ( fallback ) this.choose( drawer, fallback );
            }
        );

        this.sync();
    }

    private turn (): boolean
    {
        const ids = Array.from( this.lobby.users.keys() );
        if ( ids.length === 0 ) return false;

        const filtered: UUID[] = [];
        let shift = 0;

        for ( let i = 0; i < this.order.length; i++ )
        {
            const id = this.order[ i ];
            if ( this.lobby.users.has( id ) )
            {
                filtered.push( id );
            }
            else if ( i <= this.index )
            {
                shift++;
            }
        }

        this.order = filtered;
        this.index -= shift;

        for ( const id of ids )
        {
            if ( !this.order.includes( id ) ) this.order.push( id );
        }

        this.index++;
        if ( this.index >= this.order.length )
        {
            this.index = 0;
            this._round++;
        }

        if ( this._round === 0 ) this._round = 1;
        if ( this._round > this.rounds )
        {
            this.lobby.channel.emit( "game:over", { ranking: this.ranking() } );
            this.reset();
            return false;
        }

        const next = this.order[ this.index ];
        this._drawer = this.lobby.users.get( next ) ?? null;
        if ( !this._drawer ) return false;

        this._word = null;
        this._choices = Words.pick( 3, this.used );
        this._state = "choosing";
        this._deadline = Date.now() + Game.Duration.Choose * 1000;

        return true;
    }

    private finish (): void
    {
        const revealed = this._word;

        this._state = "ending";
        this._choices = [];
        this._deadline = Date.now() + Game.Duration.Reveal * 1000;

        if ( revealed )
        {
            this.chat()?.send( { content: `The word was '${revealed}'.`, type: "info" } );
        }

        this.lobby.channel.emit( "game:revealed", { word: revealed } );
        this.sync();

        this.schedule( Game.Duration.Reveal, () => this.advance() );
    }

    private schedule ( seconds: number, action: () => void ): void
    {
        this.clear();
        this.timer = setTimeout( action, seconds * 1000 );
    }

    private clear (): void
    {
        if ( this.timer )
        {
            clearTimeout( this.timer );
            this.timer = null;
        }
    }

    public reset (): void
    {
        this.clear();
        this._state = "waiting";
        this._round = 0;
        this._drawer = null;
        this._word = null;
        this._choices = [];
        this._deadline = 0;
        this.order = [];
        this.index = -1;
        this.used.clear();
        this.guessed.clear();
        this.scores.clear();
    }

    public sync (): void
    {
        this.ensure();

        const scores: Record<UUID, number> = {};
        for ( const [ id, value ] of this.scores )
        {
            scores[ id ] = value;
        }

        this.lobby.channel.emit
        (
            "game:updated",
            {
                state: this._state,
                round: this._round,
                rounds: this.rounds,
                drawer: this._drawer?.id ?? null,
                hint: this.hint,
                deadline: this._deadline,
                scores,
            }
        );
    }

    private chat (): Chat | undefined
    {
        return this.lobby.get( "chat" );
    }

    private canvas (): { clear?: () => void } | undefined
    {
        return this.lobby.get( "canvas" );
    }

    public destroy (): void
    {
        this.reset();
    }
}

export namespace Game
{
    export namespace Duration
    {
        export const Choose = 15;
        export const Round = 80;
        export const Reveal = 4;
    }

    export namespace Points
    {
        export const Base = 100;
        export const Speed = 400;
        export const Drawer = 50;
        export const Assist = 150;
    }

    export const Rounds = 3;

    export const States =
    [
        "waiting",
        "choosing",
        "drawing",
        "ending",
    ] as const

    export type State = typeof States[ number ];
}