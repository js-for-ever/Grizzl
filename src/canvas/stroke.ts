export namespace Stroke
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
    ] as const;

    export type Color = typeof Colors[ number ];

    export const Min = 2;

    export const Max = 32;

    export const Points = 1000;

    export interface Point
    {
        x: number,
        y: number,
    }

    export interface Path
    {
        points: Point[],
        color: Color,
        size: number,
        continued?: boolean,
        done?: boolean,
    }

    export interface Item
    {
        color: Color,
        size: number,
        points: Point[],
    }
}