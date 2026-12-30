import { UUID } from "../user";
import { Stroke } from "./stroke";

export namespace Payloads
{
    export interface Draw extends Stroke.Path
    {
        lobby: UUID,
    }

    export interface Clear
    {
        lobby: UUID,
    }

    export interface Undo
    {
        lobby: UUID,
    }

    export interface Redo
    {
        lobby: UUID,
    }
}