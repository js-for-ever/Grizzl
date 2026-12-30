import { UUID } from "../user";

export class Limiter
{
    private readonly timestamps = new Map<string, number>();

    public allow ( user: UUID, event: string, cooldown?: number ): boolean
    {
        if ( !cooldown || cooldown <= 0 ) return true;

        const key = `${user}:${event}`;
        const now = Date.now();
        const last = this.timestamps.get( key ) ?? 0;

        if ( now - last < cooldown * 1000 ) return false;

        this.timestamps.set( key, now );
        return true;
    }

    public clear ( user: UUID ): void
    {
        for ( const key of this.timestamps.keys() )
        {
            if ( key.startsWith( `${user}:` ) )
            {
                this.timestamps.delete( key );
            }
        }
    }
}