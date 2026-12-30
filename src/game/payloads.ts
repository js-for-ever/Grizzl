import { UUID } from "../user";

export namespace Payloads
{
    export interface Start
    {
        lobby: UUID,
    }

    export interface Choose
    {
        lobby: UUID,
        word: string,
    }
}