import type { App } from "../app";
import { Registry } from "../registry";
import { Toast } from "../ui/toast";

export namespace Chat
{
    export interface Author
    {
        id: string;
        name: string;
    }

    export interface Message
    {
        id: string;
        type: Type;
        content: string;
        timestamp: number;
        sender: "system" | Author;
    }
}

export class Chat implements Registry.Module
{
    public static readonly Key = "chat" as const;

    private readonly app: App;

    private readonly dom =
    (
        {
            messages: document.getElementById( "chat-messages" )!,
            form: document.getElementById( "chat-form" ) as HTMLFormElement,
            input: document.getElementById( "chat-input" ) as HTMLInputElement,
        }
    );

    constructor ( app: App )
    {
        this.app = app;

        this.events();
        this.network();
    }

    public clear (): void
    {
        this.dom.messages.innerHTML = "";
    }

    private append ( message: Chat.Message ): void
    {
        const line = document.createElement( "div" );
        line.className = `msg-${message.type}`;

        if ( message.sender === "system" )
        {
            line.classList.add( "msg-system" );
            line.textContent = message.content;
        }
        else
        {
            const author = document.createElement( "span" );
            author.className = "msg-author";
            author.textContent = `${message.sender.name}: `;

            line.appendChild( author );
            line.appendChild( document.createTextNode( message.content ) );
        }

        this.dom.messages.appendChild( line );
        this.dom.messages.scrollTop = this.dom.messages.scrollHeight;
    }

    private network (): void
    {
        this.app.network.on<Chat.Message>( "chat:message", ( message ) => this.append( message ) );
    }

    private events (): void
    {
        this.dom.form.addEventListener
        (
            "submit",
            async ( event ) =>
            {
                event.preventDefault();

                const content = this.dom.input.value.trim();
                const lobby = this.app.get( "lobby" )?.id;
                if ( !content || !lobby ) return;

                try
                {
                    await this.app.network.request( "chat:send", { lobby, content } );
                    this.dom.input.value = "";
                }
                catch ( error )
                {
                    Toast.show( ( error as Error ).message, "error" );
                }
            }
        );
    }

    public destroy (): void
    {
        this.clear();
    }
}

export namespace Chat
{
    export const Types =
    [
        "default",
        "close",
        "correct",
        "alert",
        "info",
    ] as const

    export type Type = typeof Types[ number ];
}