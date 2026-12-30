import type { App } from "../app";
import { Registry } from "../registry";
import { Toast } from "../ui/toast";

export namespace Lobby
{
    export interface User
    {
        id: string;
        name: string;
        socket: string;
    }

    export interface State
    {
        id: string;
        owner: string;
        cap: number;
        visibility: "public" | "private";
        users: User[];
    }

    export interface Result
    {
        lobby: string;
    }

    export interface Summary
    {
        id: string;
        owner: string;
        count: number;
        cap: number;
        state: string;
    }

    export interface List
    {
        lobbies: Summary[];
    }
}

export class Lobby implements Registry.Module
{
    public static readonly Key = "lobby" as const;

    private readonly app: App;

    private _id: string | null = null;

    public get id (): string | null
    {
        return this._id;
    }

    private state: Lobby.State | null = null;

    private items: Lobby.Summary[] = [];

    private page: number = 0;

    private readonly dom =
    (
        {
            home: document.getElementById( "home-view" )!,
            browser: document.getElementById( "browser-view" )!,
            lobby: document.getElementById( "lobby-view" )!,
            username: document.getElementById( "username-input" ) as HTMLInputElement,
            input: document.getElementById( "lobby-id-input" ) as HTMLInputElement,
            display: document.getElementById( "lobby-id-display" )!,
            count: document.getElementById( "player-count-label" )!,
            list: document.getElementById( "player-list" )!,
            total: document.getElementById( "browser-count-label" )!,
            pager: document.getElementById( "browser-page-label" )!,
            lobbies: document.getElementById( "browser-list" )!,
            quickplay: document.getElementById( "btn-quickplay" )!,
            find: document.getElementById( "btn-find" )!,
            join: document.getElementById( "btn-join-id" )!,
            create: document.getElementById( "btn-create" )!,
            visibility: document.getElementById( "btn-visibility" ) as HTMLButtonElement,
            copy: document.getElementById( "btn-copy-id" )!,
            leave: document.getElementById( "btn-leave" )!,
            menu: document.getElementById( "btn-menu" )!,
            next: document.getElementById( "btn-next-page" ) as HTMLButtonElement,
            refresh: document.getElementById( "btn-refresh-lobbies" )!,
        }
    );

    constructor ( app: App )
    {
        this.app = app;

        this.events();
        this.network();
    }

    private username (): void
    {
        const name = this.dom.username.value.trim();
        if ( name ) this.app.network.rename( name );
    }

    private open (): void
    {
        this.page = 0;
        this.dom.home.classList.add( "hidden" );
        this.dom.browser.classList.remove( "hidden" );
        this.browse();
    }

    private close (): void
    {
        this.dom.browser.classList.add( "hidden" );
        this.dom.home.classList.remove( "hidden" );
    }

    private async browse (): Promise<void>
    {
        try
        {
            const data = await this.app.network.request<Lobby.List>( "lobby:list", {} );
            this.items = data.lobbies;
            this.render();
        }
        catch ( error )
        {
            Toast.show( ( error as Error ).message, "error" );
        }
    }

    private render (): void
    {
        const pages = Math.max( 1, Math.ceil( this.items.length / Lobby.Page ) );
        if ( this.page >= pages ) this.page = 0;

        this.dom.total.textContent = `Öffentliche Lobbys (${this.items.length})`;
        this.dom.pager.textContent = `Seite ${this.page + 1}/${pages}`;
        this.dom.next.disabled = pages <= 1;

        this.dom.lobbies.innerHTML = "";

        if ( this.items.length === 0 )
        {
            const empty = document.createElement( "li" );
            empty.className = "lobby-empty";
            empty.textContent = "Keine öffentlichen Lobbys verfügbar.";
            this.dom.lobbies.appendChild( empty );
            return;
        }

        const start = this.page * Lobby.Page;
        const slice = this.items.slice( start, start + Lobby.Page );

        for ( const entry of slice )
        {
            const item = document.createElement( "li" );
            item.className = "lobby-item";

            const info = document.createElement( "div" );
            info.className = "lobby-info";

            const title = document.createElement( "span" );
            title.className = "lobby-title";
            title.textContent = `${entry.owner}'s Lobby`;
            info.appendChild( title );

            const sub = document.createElement( "div" );
            sub.className = "lobby-sub";

            const code = document.createElement( "span" );
            code.textContent = `#${entry.id.slice( 0, 8 )}`;
            sub.appendChild( code );

            const status = document.createElement( "span" );
            status.textContent = entry.state === "waiting" ? "• Wartet" : "• Läuft";
            sub.appendChild( status );

            info.appendChild( sub );
            item.appendChild( info );

            const side = document.createElement( "div" );
            side.className = "lobby-side";

            const count = document.createElement( "span" );
            count.className = "lobby-count";
            count.textContent = `${entry.count}/${entry.cap}`;
            side.appendChild( count );

            const button = document.createElement( "button" );
            button.type = "button";
            button.className = "btn-primary btn-sm";
            button.textContent = "Beitreten";
            button.disabled = entry.count >= entry.cap;

            button.addEventListener
            (
                "click",
                async () =>
                {
                    this.username();
                    try
                    {
                        await this.app.network.request<Lobby.Result>( "lobby:join", { lobby: entry.id } );
                        Toast.show( "Lobby beigetreten!", "success" );
                    }
                    catch ( error )
                    {
                        Toast.show( ( error as Error ).message, "error" );
                    }
                }
            );

            side.appendChild( button );
            item.appendChild( side );

            this.dom.lobbies.appendChild( item );
        }
    }

    public refresh (): void
    {
        if ( !this.state ) return;

        const game = this.app.get( "game" );

        this.dom.list.innerHTML = "";
        for ( const user of this.state.users )
        {
            const item = document.createElement( "li" );
            item.className = "player-item";

            const info = document.createElement( "div" );
            info.className = "player-info";

            const label = document.createElement( "span" );
            label.className = "player-name";
            label.textContent = user.name;
            info.appendChild( label );

            if ( user.id === this.state.owner )
            {
                const badge = document.createElement( "span" );
                badge.className = "tag-owner";
                badge.textContent = "HOST";
                info.appendChild( badge );
            }

            if ( game?.drawer === user.id )
            {
                const pen = document.createElement( "span" );
                pen.className = "tag-drawer";
                pen.textContent = "ZEICHNET";
                info.appendChild( pen );
            }

            item.appendChild( info );

            const score = document.createElement( "span" );
            score.className = "player-score";
            score.textContent = `${game?.score( user.id ) ?? 0} Pkt`;
            item.appendChild( score );

            this.dom.list.appendChild( item );
        }
    }

    private enter ( state: Lobby.State ): void
    {
        this._id = state.id;
        this.state = state;

        this.dom.home.classList.add( "hidden" );
        this.dom.browser.classList.add( "hidden" );
        this.dom.lobby.classList.remove( "hidden" );

        this.dom.display.textContent = `${state.id} (${state.visibility})`;
        this.dom.count.textContent = `Spieler (${state.users.length}/${state.cap})`;
        this.dom.visibility.textContent = state.visibility === "public" ? "Öffentlich" : "Privat";

        const self = ( this.app.network as { id?: string; user?: { id: string } } );
        const current = self.user?.id ?? self.id;
        this.dom.visibility.disabled = Boolean( current && current !== state.owner );

        this.refresh();
    }

    private exit (): void
    {
        this._id = null;
        this.state = null;
        this.dom.lobby.classList.add( "hidden" );
        this.dom.browser.classList.add( "hidden" );
        this.dom.home.classList.remove( "hidden" );

        this.app.get( "chat" )?.clear();
        this.app.get( "game" )?.dismiss();
        this.app.get( "game" )?.reset();
        this.app.get( "canvas" )?.clear();
    }

    private network (): void
    {
        this.app.network.on<Lobby.State>( "lobby:updated", ( state ) => this.enter( state ) );

        this.app.network.on
        (
            "lobby:kicked",
            () =>
            {
                this.exit();
                Toast.show( "Du wurdest aus der Lobby gekickt.", "error" );
            }
        );
    }

    private events (): void
    {
        this.dom.quickplay.addEventListener
        (
            "click",
            async () =>
            {
                this.username();
                try
                {
                    await this.app.network.request<Lobby.Result>( "lobby:join", {} );
                    Toast.show( "Öffentlicher Lobby beigetreten!", "success" );
                }
                catch ( error )
                {
                    Toast.show( ( error as Error ).message, "warning" );
                }
            }
        );

        this.dom.find.addEventListener( "click", () => this.open() );
        this.dom.menu.addEventListener( "click", () => this.close() );
        this.dom.refresh.addEventListener( "click", () => this.browse() );

        this.dom.next.addEventListener
        (
            "click",
            () =>
            {
                const pages = Math.max( 1, Math.ceil( this.items.length / Lobby.Page ) );
                this.page = ( this.page + 1 ) % pages;
                this.render();
            }
        );

        this.dom.join.addEventListener
        (
            "click",
            async () =>
            {
                const lobby = this.dom.input.value.trim();
                if ( !lobby ) return Toast.show( "Bitte eine Lobby-ID eingeben.", "warning" );

                this.username();
                try
                {
                    await this.app.network.request<Lobby.Result>( "lobby:join", { lobby } );
                    Toast.show( "Lobby beigetreten!", "success" );
                }
                catch ( error )
                {
                    Toast.show( ( error as Error ).message, "error" );
                }
            }
        );

        this.dom.create.addEventListener
        (
            "click",
            async () =>
            {
                this.username();
                try
                {
                    await this.app.network.request<Lobby.Result>( "lobby:create", {} );
                    Toast.show( "Neue Lobby erstellt!", "success" );
                }
                catch ( error )
                {
                    Toast.show( ( error as Error ).message, "error" );
                }
            }
        );

        this.dom.visibility.addEventListener
        (
            "click",
            async () =>
            {
                if ( !this._id || !this.state ) return;

                const visibility = this.state.visibility === "public" ? "private" : "public";

                try
                {
                    await this.app.network.request( "lobby:modify", { lobby: this._id, visibility } );
                    Toast.show( visibility === "public" ? "Lobby ist jetzt öffentlich." : "Lobby ist jetzt privat.", "success" );
                }
                catch ( error )
                {
                    Toast.show( ( error as Error ).message, "error" );
                }
            }
        );

        this.dom.copy.addEventListener
        (
            "click",
            () =>
            {
                if ( !this._id ) return;
                navigator.clipboard.writeText( this._id );
                Toast.show( "Lobby-ID kopiert!", "success" );
            }
        );

        this.dom.leave.addEventListener
        (
            "click",
            async () =>
            {
                if ( !this._id ) return;
                try
                {
                    await this.app.network.request( "lobby:leave", { lobby: this._id } );
                    this.exit();
                    Toast.show( "Lobby verlassen.", "warning" );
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
        this._id = null;
        this.state = null;
    }
}

export namespace Lobby
{
    export const Page = 5;
}