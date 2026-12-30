import { Registry } from "./registry";
import { Network } from "./network/network";
import { Lobby } from "./lobby/lobby";
import { Chat } from "./chat/chat";
import { Game } from "./game/game";
import { Canvas } from "./canvas/canvas";

type Modules =
[
    typeof Lobby,
    typeof Chat,
    typeof Game,
    typeof Canvas,
]

export class App extends Registry<Modules>
{
    public readonly network: Network;

    constructor ( url: string )
    {
        super();

        this.network = new Network( url );

        this
            .set( new Lobby( this ) )
            .set( new Chat( this ) )
            .set( new Game( this ) )
            .set( new Canvas( this ) );
    }

    public start (): void
    {
        const input = document.getElementById( "username-input" ) as HTMLInputElement | null;
        const name = input?.value.trim() || "Spieler";

        this.network.connect( name );
    }
}