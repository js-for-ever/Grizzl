export namespace Rule
{
    export type Base =
    {
        type: string,
        optional?: boolean,
    }

    export interface String extends Base
    {
        type: "string",
        regex?: string,
    }

    export interface Number extends Base
    {
        type: "number",
        min?: number,
        max?: number,
    }

    export interface Boolean extends Base
    {
        type: "boolean",
    }

    export interface Array extends Base
    {
        type: "array",
        elements: Rule, 
    }

    export interface Object extends Base
    {
        type: "object",
        rules: Rules,
    }
}

export type Rule =
    | Rule.String
    | Rule.Number
    | Rule.Boolean
    | Rule.Array
    | Rule.Object;

export type Rules = Record<string, Rule>;