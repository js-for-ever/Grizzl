import { createServer, IncomingMessage, Server as HttpServer, ServerResponse } from "http";
import { readFile } from "fs/promises";
import { join } from "path";
import { Server as SocketServer } from "socket.io";
import { Sessions } from "./network/sessions";
import { Network } from "./network/network";
import { Lobbies } from "./lobby/lobbies";

export namespace App
{
    export interface Options
    {
        port?: number,
        origin?: string,
    }
}

export class App
{
    private readonly port: number;
    public readonly http: HttpServer;
    public readonly io: SocketServer;

    public readonly sessions: Sessions;
    public readonly network: Network;

    public readonly lobbies: Lobbies;

    constructor ( options: App.Options = {} )
    {
        this.port = options.port ?? 3000;
        this.http = createServer( ( req, res ) => this.request( req, res ) );
        this.io = new SocketServer( this.http, { cors: { origin: options.origin ?? "*" } } );

        this.sessions = new Sessions();
        this.network = new Network( { io: this.io, sessions: this.sessions } );
        this.lobbies = new Lobbies(
            {
                sessions: this.sessions,
                network: this.network,
            }
        );
    }

    private async request ( req: IncomingMessage, res: ServerResponse ): Promise<void>
    {
        if ( req.url === "/" )
        {
            try
            {
                const html = await readFile( join( process.cwd(), "public", "index.html" ), "utf-8" );

                res.writeHead( 200, { "Content-Type": "text/html; charset=utf-8" } );
                res.end( html );
            }
            catch
            {
                res.writeHead( 200, { "Content-Type": "text/plain" } );
                res.end( "Skribbl Socket Server is running." );
            }

            return;
        }

        res.writeHead( 404 );
        res.end();
    }

    public start (): void
    {
        this.network.listen();

        this.http.listen( this.port, () => console.log( `[App] Server running on http://localhost:${this.port}` ) );
    }
}