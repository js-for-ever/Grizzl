export class Words
{
    public static readonly List =
    [
        "Apfel", "Auto", "Bahnhof", "Ballon", "Banane", "Baum", "Berg", "Biene",
        "Blume", "Boot", "Brille", "Brücke", "Buch", "Burg", "Computer", "Dinosaurier",
        "Drache", "Eisbär", "Elefant", "Fahrrad", "Fernseher", "Feuerwehr", "Fisch",
        "Flugzeug", "Frosch", "Gitarre", "Haus", "Hubschrauber", "Hund", "Insel",
        "Kaktus", "Kamera", "Katze", "Kerze", "Klavier", "Krone", "Kuchen", "Leuchtturm",
        "Löwe", "Mond", "Pinguin", "Pirat", "Pizza", "Rakete", "Regenbogen", "Roboter",
        "Schildkröte", "Schloss", "Schneemann", "Sonne", "Spinne", "Tasse", "Telefon",
        "Tisch", "Uhr", "Vogel", "Vulkan", "Wal", "Wolke", "Zug",
    ] as const;

    public static pick ( count: number, exclude: ReadonlySet<string> = new Set() ): string[]
    {
        const pool = this.List.filter( ( word ) => !exclude.has( word ) );
        const source = pool.length >= count ? pool : [ ...this.List ];

        for ( let i = source.length - 1; i > 0; i-- )
        {
            const j = Math.floor( Math.random() * ( i + 1 ) );
            [ source[ i ], source[ j ] ] = [ source[ j ], source[ i ] ];
        }

        return source.slice( 0, count );
    }

    public static mask ( word: string ): string
    {
        return word
            .split( "" )
            .map( ( char ) => ( char === " " || char === "-" ? char : "_" ) )
            .join( " " );
    }
}