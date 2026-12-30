import { Socket } from "socket.io";
import { Rules } from "./rule";
import { User } from "../user";

export interface Action<$Target = any, $Payload = any, $Result = unknown>
{
    cooldown?: number;
    rules: Rules | null;
    callback: ( target: $Target, user: User, payload: $Payload, socket: Socket ) => $Result | Promise<$Result>;
}

export type Actions<$Target = any> = Record<string, Action<$Target, any, any>>;

export interface Handler<$Target = any, $Key extends string = string>
{
    readonly key: $Key;
    readonly actions: Actions<$Target>;
    connect? ( target: $Target, user: User, socket: Socket ): void;
    disconnect? ( target: $Target, user: User, socket: Socket ): void;
}