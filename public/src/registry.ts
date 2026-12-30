export namespace Registry
{
    export interface Module
    {
        destroy? (): void;
    }

    export interface Constructor<$Module extends Module = Module>
    {
        readonly Key: string;
        new ( ...args: any[] ): $Module;
    }

    export type Map<$Modules extends readonly Constructor[]> =
    {
        [ $Constructor in $Modules[ number ] as $Constructor[ "Key" ] ]: InstanceType<$Constructor>;
    }
}

export class Registry
<
    $Modules extends readonly Registry.Constructor[] = readonly Registry.Constructor[],
    $Map extends Registry.Map<$Modules> = Registry.Map<$Modules>,
>
{
    private readonly modules = {} as Partial<$Map>;

    public set <$Module extends InstanceType<$Modules[ number ]>> ( module: $Module ): this
    {
        const type = ( module as Registry.Module ).constructor as Registry.Constructor;
        const key = type.Key as keyof $Map;

        this.modules[ key ] = module as $Map[ keyof $Map ];

        return this;
    }

    public get <$Key extends keyof $Map> ( key: $Key ): $Map[ $Key ] | undefined
    {
        return this.modules[ key ];
    }

    public has ( key: keyof $Map ): boolean
    {
        return key in this.modules;
    }

    public destroy (): void
    {
        for ( const key of Object.keys( this.modules ) as Array<keyof $Map> )
        {
            ( this.modules[ key ] as Registry.Module | undefined )?.destroy?.();
            delete this.modules[ key ];
        }
    }
}