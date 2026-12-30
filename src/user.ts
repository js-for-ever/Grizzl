export type Id = number;
export type UUID = `${string}-${string}-${string}-${string}`;
export namespace UUID
{
    export const Regex = "^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$";
}

export namespace User
{
    export interface Options
    {
        id?: UUID,
        name: string,
        socket: UUID,
    }
}

export class User
{
    public readonly id: UUID;
    public readonly name: string;
    public readonly socket: UUID;

    constructor ( options: User.Options )
    {
        this.id = options.id ?? crypto.randomUUID();
        this.name = options.name;
        this.socket = options.socket;
    }
}
