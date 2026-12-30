import { io, Socket } from "socket.io-client";

export namespace Network
{
    export interface Response<$Data = unknown>
    {
        ok: boolean;
        data?: $Data;
        error?: string;
    }

    export interface Auth
    {
        username?: string;
    }
}

export class Network
{
    private readonly socket: Socket;

    private readonly dom =
    (
        {
            badge: document.getElementById( "status-badge" ),
            status: document.getElementById( "status-text" ),
        }
    );

    constructor ( url: string )
    {
        this.socket = io
        (
            url,
            {
                autoConnect: false,
                transports: [ "websocket" ],
            }
        );

        this.lifecycle();
    }

    private lifecycle (): void
    {
        this.socket.on
        (
            "connect",
            () =>
            {
                if ( this.dom.badge ) this.dom.badge.className = "status-badge connected";
                if ( this.dom.status ) this.dom.status.textContent = `Online (${this.socket.id?.slice( 0, 4 )})`;
            }
        );

        this.socket.on
        (
            "disconnect",
            () =>
            {
                if ( this.dom.badge ) this.dom.badge.className = "status-badge disconnected";
                if ( this.dom.status ) this.dom.status.textContent = "Offline";
            }
        );
    }

    public connect ( name: string ): void
    {
        this.socket.auth = { username: name };
        this.socket.connect();
    }

    public rename ( name: string ): void
    {
        const current = ( this.socket.auth as Network.Auth )?.username;
        if ( current === name ) return;

        this.socket.auth = { username: name };
        if ( this.socket.connected )
        {
            this.socket.disconnect().connect();
        }
    }

    public disconnect (): void
    {
        this.socket.disconnect();
    }

    public on <$Payload> ( event: string, handler: ( payload: $Payload ) => void ): void
    {
        this.socket.on( event, handler );
    }

    public off <$Payload> ( event: string, handler?: ( payload: $Payload ) => void ): void
    {
        this.socket.off( event, handler );
    }

    public send ( event: string, payload: unknown = {} ): void
    {
        this.socket.emit( event, payload );
    }

    public request <$Result = void> ( event: string, payload: unknown = {} ): Promise<$Result>
    {
        return new Promise
        (
            ( resolve, reject ) =>
            {
                this.socket.emit
                (
                    event,
                    payload,
                    ( response: Network.Response<$Result> ) =>
                    {
                        if ( !response?.ok ) return reject( new Error( response?.error ?? "REQUEST_FAILED" ) );
                        resolve( response.data as $Result );
                    }
                );
            }
        );
    }
}