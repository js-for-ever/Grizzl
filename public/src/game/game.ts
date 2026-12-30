import type { App } from "../app";
import { Registry } from "../registry";
import { Toast } from "../ui/toast";

export namespace Game
{
    export interface Update
    {
        state: State;
        round: number;
        rounds: number;
        drawer: string | null;
        hint: string;
        deadline: number;
        scores?: Record<string, number>;
    }

    export interface Choices
    {
        choices: string[];
        deadline: number;
    }

    export interface Word
    {
        word: string;
        points?: number;
    }

    export interface Revealed
    {
        word: string | null;
    }

    export interface Score
    {
        id: string;
        name: string;
        score: number;
    }

    export interface Over
    {
        ranking: Score[];
    }
}

export class Game implements Registry.Module
{
    public static readonly Key = "game" as const;

    private readonly app: App;

    private readonly dom =
    (
        {
            round: document.getElementById( "round-display" )!,
            word: document.getElementById( "word-display" )!,
            timer: document.getElementById( "timer-display" )!,
            overlay: document.getElementById( "word-overlay" )!,
            choices: document.getElementById( "word-choices" )!,
            start: document.getElementById( "btn-start-game" ) as HTMLButtonElement | null,
            result: document.getElementById( "gameover-overlay" )!,
            winner: document.getElementById( "gameover-winner" )!,
            ranking: document.getElementById( "gameover-ranking" )!,
            close: document.getElementById( "btn-gameover-close" )!,
        }
    );

    private deadline: number = 0;

    private timer: number | null = null;

    private scores = new Map<string, number>();

    private _drawer: string | null = null;

    public get drawer (): string | null
    {
        return this._drawer;
    }

    constructor ( app: App )
    {
        this.app = app;

        this.events();
        this.network();
        this.reset();
    }

    public score ( user: string ): number
    {
        return this.scores.get( user ) ?? 0;
    }

    public dismiss (): void
    {
        this.dom.result.classList.add( "hidden" );
    }

    public reset (): void
    {
        this.stop();
        this.deadline = 0;
        this._drawer = null;
        this.scores.clear();
        this.dom.round.textContent = "Wartet auf Start";
        this.dom.word.textContent = "WARTERAUM";
        this.dom.timer.textContent = "--s";
        this.dom.overlay.classList.add( "hidden" );
        if ( this.dom.start ) this.dom.start.disabled = false;
        this.canvas( false );
        this.app.get( "lobby" )?.refresh();
    }

    private canvas ( enabled: boolean ): void
    {
        this.app.get( "canvas" )?.toggle( enabled );
    }

    private start (): void
    {
        this.stop();
        this.tick();
        this.timer = window.setInterval( () => this.tick(), 250 );
    }

    private stop (): void
    {
        if ( this.timer !== null )
        {
            clearInterval( this.timer );
            this.timer = null;
        }
    }

    private tick (): void
    {
        if ( !this.deadline )
        {
            this.dom.timer.textContent = "--s";
            return;
        }

        const remaining = Math.max( 0, Math.ceil( ( this.deadline - Date.now() ) / 1000 ) );
        this.dom.timer.textContent = `${remaining}s`;
    }

    private over ( ranking: Game.Score[] ): void
    {
        const top = ranking[ 0 ];
        this.dom.winner.textContent = top
            ? `Gewinner: ${top.name} (${top.score} Pkt)`
            : "Spiel beendet!";

        this.dom.ranking.innerHTML = "";

        ranking.forEach
        (
            ( entry, index ) =>
            {
                const item = document.createElement( "li" );
                item.className = index === 0 ? "ranking-item first" : "ranking-item";

                const rank = document.createElement( "span" );
                rank.className = "ranking-rank";
                rank.textContent = `#${index + 1}`;
                item.appendChild( rank );

                const name = document.createElement( "span" );
                name.textContent = entry.name;
                item.appendChild( name );

                const points = document.createElement( "span" );
                points.className = "ranking-score";
                points.textContent = `${entry.score} Pkt`;
                item.appendChild( points );

                this.dom.ranking.appendChild( item );
            }
        );

        this.dom.result.classList.remove( "hidden" );
    }

    private network (): void
    {
        this.app.network.on<Game.Update>
        (
            "game:updated",
            ( state ) =>
            {
                this.deadline = state.deadline;
                this._drawer = state.drawer;

                this.scores.clear();
                if ( state.scores )
                {
                    for ( const [ id, value ] of Object.entries( state.scores ) )
                    {
                        this.scores.set( id, value );
                    }
                }

                this.app.get( "lobby" )?.refresh();

                if ( state.state === "waiting" )
                {
                    this.reset();
                    return;
                }

                this.dismiss();
                if ( this.dom.start ) this.dom.start.disabled = true;

                this.start();
                this.dom.round.textContent = `Runde ${state.round}/${state.rounds}`;

                if ( state.state === "choosing" )
                {
                    this.dom.word.textContent = "WORT WIRD GEWÄHLT...";
                    this.canvas( false );
                }
                else if ( state.state === "drawing" )
                {
                    this.dom.overlay.classList.add( "hidden" );
                    if ( state.hint ) this.dom.word.textContent = state.hint;
                }
                else if ( state.state === "ending" )
                {
                    this.dom.overlay.classList.add( "hidden" );
                    this.canvas( false );
                }
            }
        );

        this.app.network.on<Game.Choices>
        (
            "game:choices",
            ( payload ) =>
            {
                this.dom.choices.innerHTML = "";

                for ( const word of payload.choices )
                {
                    const button = document.createElement( "button" );
                    button.className = "btn-primary";
                    button.textContent = word;
                    button.addEventListener
                    (
                        "click",
                        async () =>
                        {
                            const lobby = this.app.get( "lobby" )?.id;
                            if ( !lobby ) return;

                            try
                            {
                                await this.app.network.request( "game:choose", { lobby, word } );
                                this.dom.overlay.classList.add( "hidden" );
                            }
                            catch ( error )
                            {
                                Toast.show( ( error as Error ).message, "error" );
                            }
                        }
                    );
                    this.dom.choices.appendChild( button );
                }

                this.dom.overlay.classList.remove( "hidden" );
            }
        );

        this.app.network.on<Game.Word>
        (
            "game:word",
            ( payload ) =>
            {
                this.dom.word.textContent = payload.word.toUpperCase();
                this.canvas( true );
            }
        );

        this.app.network.on<Game.Word>
        (
            "game:guessed",
            ( payload ) =>
            {
                this.dom.word.textContent = payload.word.toUpperCase();
                if ( payload.points )
                {
                    Toast.show( `Richtig geraten! +${payload.points} Punkte`, "success" );
                }
            }
        );

        this.app.network.on<Game.Revealed>
        (
            "game:revealed",
            ( payload ) =>
            {
                if ( payload.word )
                {
                    this.dom.word.textContent = payload.word.toUpperCase();
                    Toast.show( `Das Wort war: ${payload.word}`, "warning" );
                }
            }
        );

        this.app.network.on<Game.Over>
        (
            "game:over",
            ( payload ) =>
            {
                this.over( payload.ranking );
            }
        );
    }

    private events (): void
    {
        this.dom.close.addEventListener( "click", () => this.dismiss() );

        this.dom.start?.addEventListener
        (
            "click",
            async () =>
            {
                const lobby = this.app.get( "lobby" )?.id;
                if ( !lobby ) return;

                try
                {
                    await this.app.network.request( "game:start", { lobby } );
                }
                catch ( error )
                {
                    Toast.show( ( error as Error ).message, "warning" );
                }
            }
        );
    }

    public destroy (): void
    {
        this.stop();
    }
}

export namespace Game
{
    export const States =
    [
        "waiting",
        "choosing",
        "drawing",
        "ending",
    ] as const

    export type State = typeof States[ number ];
}