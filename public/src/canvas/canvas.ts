import type { App } from "../app";
import { Registry } from "../registry";
import { Toast } from "../ui/toast";

export namespace Canvas
{
    export interface Point
    {
        x: number;
        y: number;
    }

    export interface Path
    {
        points: Point[];
        color: Color;
        size: number;
        continued?: boolean;
        done?: boolean;
    }

    export interface Item
    {
        color: Color;
        size: number;
        points: Point[];
    }

    export interface History
    {
        undoable: boolean;
        redoable: boolean;
    }

    export interface Sync extends History
    {
        strokes: Item[];
    }
}

export class Canvas implements Registry.Module
{
    public static readonly Key = "canvas" as const;

    private readonly app: App;

    private readonly dom =
    (
        {
            canvas: document.getElementById( "draw-canvas" ) as HTMLCanvasElement,
            toolbar: document.getElementById( "canvas-toolbar" )!,
            swatches: document.getElementById( "color-swatches" )!,
            clear: document.getElementById( "btn-clear-canvas" ),
            undo: document.getElementById( "btn-undo-canvas" ) as HTMLButtonElement | null,
            redo: document.getElementById( "btn-redo-canvas" ) as HTMLButtonElement | null,
        }
    );

    private readonly context: CanvasRenderingContext2D;

    private color: Canvas.Color = Canvas.Colors[ 0 ];

    private size: number = 7;

    private enabled: boolean = false;

    private drawing: boolean = false;

    private stroke: Canvas.Point[] = [];

    private pending: Canvas.Point[] = [];

    private queue: Canvas.Path[] = [];

    private cursor: number = 0;

    private continued: boolean = false;

    private frame: number | null = null;

    private last: number = 0;

    private bounds: DOMRect | null = null;

    constructor ( app: App )
    {
        this.app = app;
        this.context = this.dom.canvas.getContext( "2d", { alpha: false } )!;

        this.dom.canvas.width = Canvas.Width;
        this.dom.canvas.height = Canvas.Height;

        this.clear();
        this.swatches();
        this.toolbar();
        this.pointer();
        this.network();
        this.toggle( false );
    }

    public toggle ( enabled: boolean ): void
    {
        if ( !enabled && this.drawing )
        {
            this.finish();
        }

        this.enabled = enabled;
        this.dom.canvas.classList.toggle( "locked", !enabled );
        this.dom.toolbar.classList.toggle( "disabled", !enabled );
    }

    public clear (): void
    {
        this.queue = [];
        this.context.fillStyle = "#ffffff";
        this.context.fillRect( 0, 0, Canvas.Width, Canvas.Height );
    }

    private schedule (): void
    {
        if ( this.frame !== null ) return;

        this.frame = window.requestAnimationFrame( ( now ) => this.loop( now ) );
    }

    private loop ( now: number ): void
    {
        this.frame = null;

        if ( this.drawing )
        {
            this.incremental();

            if ( now - this.last >= Canvas.Interval )
            {
                this.flush( false );
                this.last = now;
            }
        }

        if ( this.queue.length > 0 )
        {
            this.drain();
        }

        if ( this.drawing || this.queue.length > 0 )
        {
            this.schedule();
        }
    }

    private drain (): void
    {
        const batch = this.queue;
        this.queue = [];

        for ( const path of batch )
        {
            this.draw( path );
        }
    }

    private midpoint ( a: Canvas.Point, b: Canvas.Point ): Canvas.Point
    {
        return (
            {
                x: ( a.x + b.x ) * 0.5,
                y: ( a.y + b.y ) * 0.5,
            }
        );
    }

    private dot ( point: Canvas.Point, color: string, size: number ): void
    {
        this.context.fillStyle = color;
        this.context.beginPath();
        this.context.arc( point.x * Canvas.Width, point.y * Canvas.Height, size * 0.5, 0, Math.PI * 2 );
        this.context.fill();
    }

    private incremental (): void
    {
        const length = this.stroke.length;
        if ( length < 2 || this.cursor >= length ) return;

        this.context.strokeStyle = this.color;
        this.context.lineWidth = this.size;
        this.context.lineCap = "round";
        this.context.lineJoin = "round";
        this.context.beginPath();

        if ( this.cursor < 1 ) this.cursor = 1;

        while ( this.cursor < length )
        {
            if ( this.cursor === 1 )
            {
                const p0 = this.stroke[ 0 ];
                const mid = this.midpoint( p0, this.stroke[ 1 ] );
                this.context.moveTo( p0.x * Canvas.Width, p0.y * Canvas.Height );
                this.context.lineTo( mid.x * Canvas.Width, mid.y * Canvas.Height );
            }
            else
            {
                const p1 = this.stroke[ this.cursor - 2 ];
                const p2 = this.stroke[ this.cursor - 1 ];
                const p3 = this.stroke[ this.cursor ];
                const m1 = this.midpoint( p1, p2 );
                const m2 = this.midpoint( p2, p3 );

                this.context.moveTo( m1.x * Canvas.Width, m1.y * Canvas.Height );
                this.context.quadraticCurveTo( p2.x * Canvas.Width, p2.y * Canvas.Height, m2.x * Canvas.Width, m2.y * Canvas.Height );
            }

            this.cursor++;
        }

        this.context.stroke();
    }

    private draw ( path: Canvas.Path ): void
    {
        const points = path.points;
        if ( points.length === 0 ) return;

        if ( points.length === 1 )
        {
            this.dot( points[ 0 ], path.color, path.size );
            return;
        }

        this.context.strokeStyle = path.color;
        this.context.lineWidth = path.size;
        this.context.lineCap = "round";
        this.context.lineJoin = "round";
        this.context.beginPath();

        if ( points.length === 2 )
        {
            const start = path.continued ? this.midpoint( points[ 0 ], points[ 1 ] ) : points[ 0 ];
            this.context.moveTo( start.x * Canvas.Width, start.y * Canvas.Height );
            this.context.lineTo( points[ 1 ].x * Canvas.Width, points[ 1 ].y * Canvas.Height );
            this.context.stroke();
            return;
        }

        const first = this.midpoint( points[ 0 ], points[ 1 ] );

        if ( path.continued )
        {
            this.context.moveTo( first.x * Canvas.Width, first.y * Canvas.Height );
        }
        else
        {
            this.context.moveTo( points[ 0 ].x * Canvas.Width, points[ 0 ].y * Canvas.Height );
            this.context.lineTo( first.x * Canvas.Width, first.y * Canvas.Height );
        }

        for ( let i = 1; i < points.length - 1; i++ )
        {
            const mid = this.midpoint( points[ i ], points[ i + 1 ] );
            this.context.quadraticCurveTo( points[ i ].x * Canvas.Width, points[ i ].y * Canvas.Height, mid.x * Canvas.Width, mid.y * Canvas.Height );
        }

        if ( path.done )
        {
            const last = points[ points.length - 1 ];
            this.context.lineTo( last.x * Canvas.Width, last.y * Canvas.Height );
        }

        this.context.stroke();
    }

    private history ( state: Canvas.History ): void
    {
        if ( this.dom.undo ) this.dom.undo.disabled = !state.undoable;
        if ( this.dom.redo ) this.dom.redo.disabled = !state.redoable;
    }

    private sync ( state: Canvas.Sync ): void
    {
        this.clear();

        for ( const item of state.strokes )
        {
            this.draw
            (
                {
                    points: item.points,
                    color: item.color,
                    size: item.size,
                    continued: false,
                    done: true,
                }
            );
        }

        if ( this.drawing && this.stroke.length > 0 )
        {
            this.draw
            (
                {
                    points: this.stroke,
                    color: this.color,
                    size: this.size,
                    continued: false,
                    done: false,
                }
            );
            this.cursor = this.stroke.length;
        }

        this.history( state );
    }

    private round ( value: number ): number
    {
        return Math.round( value * Canvas.Precision ) / Canvas.Precision;
    }

    private normalize ( event: PointerEvent ): Canvas.Point
    {
        const rect = this.bounds ?? this.dom.canvas.getBoundingClientRect();
        const x = this.round( Math.min( 1, Math.max( 0, ( event.clientX - rect.left ) / rect.width ) ) );
        const y = this.round( Math.min( 1, Math.max( 0, ( event.clientY - rect.top ) / rect.height ) ) );
        return { x, y };
    }

    private append ( point: Canvas.Point ): void
    {
        const last = this.stroke[ this.stroke.length - 1 ];
        if ( last )
        {
            const dx = point.x - last.x;
            const dy = point.y - last.y;
            if ( dx * dx + dy * dy < Canvas.Distance * Canvas.Distance )
            {
                return;
            }
        }

        this.stroke.push( point );
        this.pending.push( point );
    }

    private flush ( done: boolean ): void
    {
        const lobby = this.app.get( "lobby" )?.id;
        if ( !lobby || this.pending.length === 0 ) return;

        if ( !done && this.pending.length < 3 ) return;

        while ( this.pending.length > 0 )
        {
            const final = this.pending.length <= Canvas.Batch;
            const chunk = final
                ? [ ...this.pending ]
                : this.pending.slice( 0, Canvas.Batch );

            const payload: Canvas.Path =
            {
                points: chunk,
                color: this.color,
                size: this.size,
                continued: this.continued,
                done: done && final,
            };

            this.app.network.send( "canvas:draw", { lobby, ...payload } );

            if ( final )
            {
                if ( done )
                {
                    this.pending = [];
                    this.continued = false;
                }
                else
                {
                    this.pending = this.pending.slice( -2 );
                    this.continued = true;
                }
                break;
            }
            else
            {
                this.pending = this.pending.slice( Canvas.Batch - 2 );
                this.continued = true;
            }
        }
    }

    private finish (): void
    {
        if ( !this.drawing ) return;

        this.incremental();

        if ( this.stroke.length >= 2 )
        {
            const previous = this.stroke[ this.stroke.length - 2 ];
            const last = this.stroke[ this.stroke.length - 1 ];
            const mid = this.midpoint( previous, last );

            this.context.strokeStyle = this.color;
            this.context.lineWidth = this.size;
            this.context.lineCap = "round";
            this.context.beginPath();
            this.context.moveTo( mid.x * Canvas.Width, mid.y * Canvas.Height );
            this.context.lineTo( last.x * Canvas.Width, last.y * Canvas.Height );
            this.context.stroke();
        }

        this.flush( true );
        this.drawing = false;
        this.stroke = [];
        this.pending = [];
        this.cursor = 0;
        this.continued = false;
        this.bounds = null;
    }

    private swatches (): void
    {
        for ( const hex of Canvas.Colors )
        {
            const button = document.createElement( "button" );
            button.type = "button";
            button.className = hex === this.color ? "swatch-btn active" : "swatch-btn";
            button.style.backgroundColor = hex;

            button.addEventListener
            (
                "click",
                () =>
                {
                    this.color = hex;
                    for ( const element of this.dom.swatches.querySelectorAll( ".swatch-btn" ) )
                    {
                        element.classList.remove( "active" );
                    }
                    button.classList.add( "active" );
                }
            );

            this.dom.swatches.appendChild( button );
        }
    }

    private toolbar (): void
    {
        const buttons = document.querySelectorAll<HTMLButtonElement>( ".size-btn" );
        for ( const button of buttons )
        {
            button.addEventListener
            (
                "click",
                () =>
                {
                    const parsed = Number( button.dataset.size );
                    if ( Number.isFinite( parsed ) ) this.size = parsed;

                    for ( const element of buttons ) element.classList.remove( "active" );
                    button.classList.add( "active" );
                }
            );
        }

        this.dom.clear?.addEventListener
        (
            "click",
            async () =>
            {
                const lobby = this.app.get( "lobby" )?.id;
                if ( !lobby ) return;

                try
                {
                    await this.app.network.request( "canvas:clear", { lobby } );
                }
                catch ( error )
                {
                    Toast.show( ( error as Error ).message, "error" );
                }
            }
        );

        this.dom.undo?.addEventListener
        (
            "click",
            async () =>
            {
                const lobby = this.app.get( "lobby" )?.id;
                if ( !lobby ) return;

                try
                {
                    await this.app.network.request( "canvas:undo", { lobby } );
                }
                catch ( error )
                {
                    Toast.show( ( error as Error ).message, "error" );
                }
            }
        );

        this.dom.redo?.addEventListener
        (
            "click",
            async () =>
            {
                const lobby = this.app.get( "lobby" )?.id;
                if ( !lobby ) return;

                try
                {
                    await this.app.network.request( "canvas:redo", { lobby } );
                }
                catch ( error )
                {
                    Toast.show( ( error as Error ).message, "error" );
                }
            }
        );
    }

    private pointer (): void
    {
        this.dom.canvas.addEventListener
        (
            "pointerdown",
            ( event ) =>
            {
                if ( !this.enabled || event.button !== 0 ) return;
                this.dom.canvas.setPointerCapture( event.pointerId );
                this.bounds = this.dom.canvas.getBoundingClientRect();

                const start = this.normalize( event );
                this.drawing = true;
                this.stroke = [ start ];
                this.pending = [ start ];
                this.cursor = 1;
                this.continued = false;
                this.last = performance.now();

                this.dot( start, this.color, this.size );
                this.schedule();
            }
        );

        this.dom.canvas.addEventListener
        (
            "pointermove",
            ( event ) =>
            {
                if ( !this.enabled || !this.drawing ) return;

                const events = typeof event.getCoalescedEvents === "function"
                    ? event.getCoalescedEvents()
                    : [ event ];

                for ( const item of events )
                {
                    this.append( this.normalize( item ) );
                }

                this.schedule();
            }
        );

        const stop = () => this.finish();

        this.dom.canvas.addEventListener( "pointerup", stop );
        this.dom.canvas.addEventListener( "pointercancel", stop );
    }

    private network (): void
    {
        this.app.network.on<Canvas.Path>
        (
            "canvas:draw",
            ( path ) =>
            {
                this.queue.push( path );
                this.schedule();
            }
        );

        this.app.network.on<Canvas.History>( "canvas:state", ( state ) => this.history( state ) );
        this.app.network.on<Canvas.Sync>( "canvas:sync", ( state ) => this.sync( state ) );
        this.app.network.on( "canvas:cleared", () => this.clear() );
    }

    public destroy (): void
    {
        if ( this.frame !== null )
        {
            cancelAnimationFrame( this.frame );
            this.frame = null;
        }

        this.clear();
    }
}

export namespace Canvas
{
    export const Colors =
    [
        "#18181b",
        "#ffffff",
        "#ef4444",
        "#f97316",
        "#eab308",
        "#22c55e",
        "#3b82f6",
        "#8b5cf6",
        "#ec4899",
        "#92400e",
        "#64748b",
    ] as const

    export type Color = typeof Colors[ number ];

    export const Interval = 25;

    export const Distance = 0.0045;

    export const Batch = 120;

    export const Precision = 10000;

    export const Width = 800;

    export const Height = 600;
}