import { Rule, Rules } from "./rule";

export class ValidationError extends Error
{
    constructor ( message: string )
    {
        super( message );
        this.name = "ValidationError";
    }
}

export class Sanitizer
{
    public static sanitize <T extends Record<string, unknown>> ( raw: unknown, rules: Rules | null ): T
    {
        if ( rules === null ) return {} as T;
        if ( typeof raw !== "object" || raw === null || Array.isArray( raw ) )
        {
            throw new ValidationError( "Payload must be an object" );
        }

        const record = raw as Record<string, unknown>;
        const result: Record<string, unknown> = {};

        for ( const [ key, rule ] of Object.entries( rules ) )
        {
            const value = record[ key ];

            if ( value === undefined || value === null )
            {
                if ( rule.optional ) continue;
                throw new ValidationError( `Missing required field "${key}"` );
            }

            result[ key ] = this.validate( value, rule, key );
        }

        return result as T;
    }

    private static validate ( value: unknown, rule: Rule, path: string ): unknown
    {
        switch ( rule.type )
        {
            case "string":
            {
                if ( typeof value !== "string" )
                {
                    throw new ValidationError( `Field "${path}" must be a string` );
                }

                const trimmed = value.trim();
                if ( rule.regex && !new RegExp( rule.regex ).test( trimmed ) )
                {
                    throw new ValidationError( `Field "${path}" has an invalid format` );
                }

                return trimmed;
            }

            case "number":
            {
                if ( typeof value !== "number" || !Number.isFinite( value ) )
                {
                    throw new ValidationError( `Field "${path}" must be a valid number` );
                }

                if ( rule.min !== undefined && value < rule.min )
                {
                    throw new ValidationError( `Field "${path}" must be at least ${rule.min}` );
                }

                if ( rule.max !== undefined && value > rule.max )
                {
                    throw new ValidationError( `Field "${path}" must be at most ${rule.max}` );
                }

                return value;
            }

            case "boolean":
            {
                if ( typeof value !== "boolean" )
                {
                    throw new ValidationError( `Field "${path}" must be a boolean` );
                }

                return value;
            }

            case "array":
            {
                if ( !Array.isArray( value ) )
                {
                    throw new ValidationError( `Field "${path}" must be an array` );
                }

                return value.map( ( item, index ) => this.validate( item, rule.elements, `${path}[${index}]` ) );
            }

            case "object":
            {
                return this.sanitize( value, rule.rules );
            }
        }
    }
}