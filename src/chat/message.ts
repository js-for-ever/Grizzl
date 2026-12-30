import { User, UUID } from "../user";

export namespace Message
{
    export type Sender = User | "system";
    export type Receiver = User | "all";

    export interface Options
    {
        type?: Type,
        sender?: Sender,
        receiver?: Receiver,
        content: string,
    }
}

export class Message
{
    public readonly id: UUID = crypto.randomUUID();
    public readonly timestamp: number = Date.now();

    public readonly type: Message.Type;
    public readonly sender: Message.Sender;
    public readonly receiver: Message.Receiver;
    public readonly content: string;

    constructor ( options: Message.Options )
    {
        this.sender = options.sender ?? "system";
        this.receiver = options.receiver ?? "all";
        this.type = options.type ?? ( this.sender === "system" ? "info" : "default" );
        this.content = options.content;
    }

    public json ()
    {
        return (
            {
                id: this.id,
                type: this.type,
                content: this.content,
                timestamp: this.timestamp,
                sender: this.sender === "system"
                    ? "system"
                    : { id: this.sender.id, name: this.sender.name },
            }
        );
    }
}

export namespace Message
{
    export const Types =
    [
        "default",
        "close",
        "correct",
        "alert",
        "info",
    ] as const;

    export type Type = typeof Types[ number ];

    export const Max = 200;
}