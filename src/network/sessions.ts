import { User, UUID } from "../user";

export class Sessions
{
    private readonly users = new Map<UUID, User>();

    public get ( id: UUID ): User | undefined
    {
        return this.users.get( id );
    }

    public add ( user: User ): void
    {
        this.users.set( user.id, user );
    }

    public remove ( id: UUID ): boolean
    {
        return this.users.delete( id );
    }

    public get count (): number
    {
        return this.users.size;
    }
}