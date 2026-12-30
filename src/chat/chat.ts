import { Lobby } from "../lobby/lobby";
import { Channel } from "../network/channel";
import { Registry } from "../registry";
import { Handler } from "./handler";
import { Message } from "./message";

export namespace Chat
{
    export interface Options
    {
        channel: Channel,
    }
}

export class Chat implements Registry.Module
{
    public static readonly Key = Handler.key;
    public static readonly Handler = Handler;

    private readonly channel: Channel;

    private _history: Message[] = [];

    public get history (): readonly Message[]
    {
        return this._history;
    }

    constructor ( options: Chat.Options )
    {
        this.channel = options.channel;
    }

    private push ( message: Message ): void
    {
        if ( message.receiver === "all" )
        {
            this._history.push( message );
            if ( this._history.length > Chat.Limit ) this._history.shift();

            this.channel.emit( "chat:message", message.json() );
        }
        else
        {
            this.channel.send( message.receiver, "chat:message", message.json() );
        }
    }

    public send ( options: Message.Options ): Message | null
    {
        const clean = options.content.trim();
        if ( clean.length === 0 || clean.length > Message.Max ) return null;

        const message = new Message
        (
            {
                ...options,
                content: clean,
            }
        );

        this.push( message );

        return message;
    }

    public clear (): void
    {
        this._history = [];
    }

    public destroy (): void
    {
        this.clear();
    }
}

export namespace Chat
{
    export const Limit = 50;
}