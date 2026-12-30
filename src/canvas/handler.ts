import { User, UUID } from "../user";
import { Payloads } from "./payloads";
import type { Canvas } from "./canvas";
import { Stroke } from "./stroke";
import { Lobby } from "../lobby/lobby";
import type { Handler as Contract } from "../network/action";

const key = "canvas" as const;

const regex = new RegExp( UUID.Regex );

function parse ( payload: Payloads.Draw ): { path?: Stroke.Path, reason?: string }
{
    if ( !payload || typeof payload !== "object" ) return { reason: "NO_PAYLOAD" };

    if ( !Stroke.Colors.includes( payload.color ) )
    {
        return { reason: `INVALID_COLOR (${String( payload.color )})` };
    }

    if ( typeof payload.size !== "number" || !Number.isFinite( payload.size ) || payload.size < Stroke.Min || payload.size > Stroke.Max )
    {
        return { reason: `INVALID_SIZE (${String( payload.size )})` };
    }

    if ( !Array.isArray( payload.points ) || payload.points.length === 0 || payload.points.length > Stroke.Points )
    {
        return { reason: `INVALID_POINTS (${payload.points?.length})` };
    }

    const points: Stroke.Point[] = [];

    for ( const point of payload.points )
    {
        if ( !point || typeof point.x !== "number" || typeof point.y !== "number" ) return { reason: "POINT_NOT_NUMBER" };
        if ( !Number.isFinite( point.x ) || !Number.isFinite( point.y ) ) return { reason: "POINT_NAN" };
        if ( point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1 ) return { reason: `POINT_BOUNDS (${point.x}, ${point.y})` };

        points.push( { x: point.x, y: point.y } );
    }

    return (
        {
            path:
            {
                points,
                color: payload.color,
                size: payload.size,
                continued: Boolean( payload.continued ),
                done: Boolean( payload.done ),
            }
        }
    );
}

export const Handler: Contract<Lobby<[ typeof Canvas ]>, typeof key> =
{
    key,
    actions:
    {
        "draw":
        {
            cooldown: 0,
            rules: null,
            callback: ( lobby, user: User, payload: Payloads.Draw ) =>
            {
                const canvas = lobby.get( key );
                if ( !canvas ) throw new Error( "CANVAS_DISABLED" );

                const { path, reason } = parse( payload );
                if ( !path ) throw new Error( `INVALID_STROKE: ${reason}` );

                if ( !canvas.draw( user, path ) ) throw new Error( "DRAW_FORBIDDEN" );
            }
        },
        "clear":
        {
            cooldown: 0.3,
            rules:
            {
                lobby: { type: "string", regex: UUID.Regex },
            },
            callback: ( lobby, user: User ) =>
            {
                const canvas = lobby.get( key );
                if ( !canvas ) throw new Error( "CANVAS_DISABLED" );

                if ( !canvas.clear( user ) ) throw new Error( "CLEAR_FORBIDDEN" );
            }
        },
        "undo":
        {
            cooldown: 0.15,
            rules:
            {
                lobby: { type: "string", regex: UUID.Regex },
            },
            callback: ( lobby, user: User ) =>
            {
                const canvas = lobby.get( key );
                if ( !canvas ) throw new Error( "CANVAS_DISABLED" );

                if ( !canvas.undo( user ) ) throw new Error( "UNDO_FORBIDDEN" );
            }
        },
        "redo":
        {
            cooldown: 0.15,
            rules:
            {
                lobby: { type: "string", regex: UUID.Regex },
            },
            callback: ( lobby, user: User ) =>
            {
                const canvas = lobby.get( key );
                if ( !canvas ) throw new Error( "CANVAS_DISABLED" );

                if ( !canvas.redo( user ) ) throw new Error( "REDO_FORBIDDEN" );
            }
        }
    },
    connect: ( lobby, user: User ) =>
    {
        lobby.get( key )?.sync( user );
    }
}