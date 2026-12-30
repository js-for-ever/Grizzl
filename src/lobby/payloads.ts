import { UUID } from "../user";
import { Lobby } from "./lobby";

export namespace Payloads
{
    export interface Create {}

    export interface Join
    {
        lobby?: UUID,
    }

    export interface Leave
    {
        lobby: UUID,
    }

    export interface Modify
    {
        lobby: UUID,
        cap?: number,
        visibility?: Lobby.Visibility,
    }

    export interface Kick
    {
        lobby: UUID,
        user: UUID,
    }
}