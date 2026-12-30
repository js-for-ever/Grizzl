export type ToastType = "success" | "error" | "warning";

export class Toast
{
    public static show ( message: string, type: ToastType = "success" ): void
    {
        const container = document.getElementById( "toast-container" );
        if ( !container ) return;

        const element = document.createElement( "div" );
        element.className = `toast ${type}`;
        element.textContent = message;

        container.appendChild( element );
        setTimeout( () => element.remove(), 3500 );
    }
}