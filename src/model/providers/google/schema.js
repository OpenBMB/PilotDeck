const GOOGLE_UNSUPPORTED_SCHEMA_KEYWORDS = new Set([
    "patternProperties",
    "additionalProperties",
    "$schema",
    "$id",
    "$ref",
    "$defs",
    "definitions",
    "examples",
    "minLength",
    "maxLength",
    "minimum",
    "maximum",
    "multipleOf",
    "pattern",
    "format",
    "minItems",
    "maxItems",
    "uniqueItems",
    "minProperties",
    "maxProperties",
]);
const META_KEYS = ["description", "title", "default"];
const VALID_GOOGLE_PARAMETER_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
export function normalizeGoogleToolSchema(schema) {
    const flattened = flattenTopLevelObjectUnion(schema);
    const cleaned = cleanSchemaForGoogle(flattened);
    if (isRecord(cleaned)) {
        const result = { ...cleaned };
        if (result.type === undefined) {
            result.type = "object";
        }
        if (!isRecord(result.properties)) {
            result.properties = {};
        }
        return result;
    }
    return { type: "object", properties: {} };
}
export function cleanSchemaForGoogle(schema) {
    return cleanSchemaForGoogleWithDefs(schema, undefined, undefined);
}
function cleanSchemaForGoogleWithDefs(schema, defs, refStack) {
    if (!schema || typeof schema !== "object") {
        return schema;
    }
    if (Array.isArray(schema)) {
        return schema.map((item) => cleanSchemaForGoogleWithDefs(item, defs, refStack));
    }
    const obj = schema;
    const nextDefs = extendSchemaDefs(defs, obj);
    const refValue = typeof obj.$ref === "string" ? obj.$ref : undefined;
    if (refValue) {
        if (refStack?.has(refValue)) {
            return {};
        }
        const resolved = tryResolveLocalRef(refValue, nextDefs);
        if (resolved !== undefined) {
            const nextRefStack = refStack ? new Set(refStack) : new Set();
            nextRefStack.add(refValue);
            const cleaned = cleanSchemaForGoogleWithDefs(resolved, nextDefs, nextRefStack);
            if (!isRecord(cleaned)) {
                return cleaned;
            }
            const result = { ...cleaned };
            copySchemaMeta(obj, result);
            return result;
        }
        const result = {};
        copySchemaMeta(obj, result);
        return result;
    }
    const union = simplifyUnion(obj, nextDefs, refStack);
    if (union !== undefined) {
        return union;
    }
    const next = {};
    for (const [key, value] of Object.entries(obj)) {
        if (GOOGLE_UNSUPPORTED_SCHEMA_KEYWORDS.has(key)) {
            continue;
        }
        if (key === "const") {
            next.enum = [value];
            continue;
        }
        if (key === "type") {
            next.type = normalizeType(value);
            continue;
        }
        if (key === "properties") {
            next.properties = cleanProperties(value, nextDefs, refStack);
            continue;
        }
        if (key === "items") {
            next.items = cleanSchemaForGoogleWithDefs(value, nextDefs, refStack);
            continue;
        }
        if (key === "required") {
            continue;
        }
        next[key] = cleanSchemaForGoogleWithDefs(value, nextDefs, refStack);
    }
    if (next.type === "array" && next.items === undefined) {
        next.items = {};
    }
    const required = cleanRequired(obj.required, next.properties);
    if (required.length > 0) {
        next.required = required;
    }
    return next;
}
function flattenTopLevelObjectUnion(schema) {
    const variantKey = Array.isArray(schema.anyOf)
        ? "anyOf"
        : Array.isArray(schema.oneOf)
            ? "oneOf"
            : null;
    if (!variantKey) {
        return schema;
    }
    const variants = schema[variantKey]
        .filter((variant) => isRecord(variant) && isRecord(variant.properties));
    if (variants.length === 0) {
        return schema;
    }
    const mergedProperties = {};
    const requiredCounts = new Map();
    for (const variant of variants) {
        for (const [key, value] of Object.entries(variant.properties)) {
            mergedProperties[key] = key in mergedProperties
                ? mergePropertySchemas(mergedProperties[key], value)
                : value;
        }
        const required = Array.isArray(variant.required) ? variant.required : [];
        for (const key of required) {
            if (typeof key === "string") {
                requiredCounts.set(key, (requiredCounts.get(key) ?? 0) + 1);
            }
        }
    }
    const baseRequired = Array.isArray(schema.required)
        ? schema.required.filter((key) => typeof key === "string")
        : undefined;
    const required = baseRequired && baseRequired.length > 0
        ? baseRequired
        : Array.from(requiredCounts.entries())
            .filter(([, count]) => count === variants.length)
            .map(([key]) => key);
    const { anyOf: _anyOf, oneOf: _oneOf, required: _required, ...baseSchema } = schema;
    return {
        ...baseSchema,
        type: "object",
        properties: mergedProperties,
        ...(required.length > 0 ? { required } : {}),
    };
}
function simplifyUnion(obj, defs, refStack) {
    const variants = Array.isArray(obj.anyOf)
        ? obj.anyOf
        : Array.isArray(obj.oneOf)
            ? obj.oneOf
            : undefined;
    if (!variants) {
        return undefined;
    }
    const nonNullVariants = variants.filter((variant) => !isNullSchema(variant));
    const flattened = tryFlattenLiteralUnion(nonNullVariants);
    if (flattened) {
        const result = flattened;
        copySchemaMeta(obj, result);
        return result;
    }
    if (nonNullVariants.length === 1) {
        const cleaned = cleanSchemaForGoogleWithDefs(nonNullVariants[0], defs, refStack);
        if (isRecord(cleaned)) {
            const result = { ...cleaned };
            copySchemaMeta(obj, result);
            return result;
        }
        return cleaned;
    }
    return undefined;
}
function cleanProperties(properties, defs, refStack) {
    if (!isRecord(properties)) {
        return {};
    }
    const next = {};
    for (const [key, value] of Object.entries(properties)) {
        if (!VALID_GOOGLE_PARAMETER_NAME.test(key)) {
            continue;
        }
        next[key] = cleanSchemaForGoogleWithDefs(value, defs, refStack);
    }
    return next;
}
function cleanRequired(required, properties) {
    if (!Array.isArray(required) || !isRecord(properties)) {
        return [];
    }
    return required.filter((key) => typeof key === "string" && key in properties);
}
function mergePropertySchemas(existing, incoming) {
    const existingValues = extractEnumValues(existing);
    const incomingValues = extractEnumValues(incoming);
    if (existingValues || incomingValues) {
        const values = Array.from(new Set([...(existingValues ?? []), ...(incomingValues ?? [])]));
        const result = { enum: values };
        const type = values.length > 0 && values.every((value) => typeof value === typeof values[0])
            ? typeof values[0]
            : undefined;
        if (type) {
            result.type = type;
        }
        for (const source of [existing, incoming]) {
            if (isRecord(source)) {
                copySchemaMeta(source, result);
            }
        }
        return result;
    }
    return existing ?? incoming;
}
function tryFlattenLiteralUnion(variants) {
    if (variants.length === 0) {
        return undefined;
    }
    const values = [];
    let commonType;
    for (const variant of variants) {
        const extracted = extractSingleEnumValue(variant);
        if (!extracted) {
            return undefined;
        }
        if (commonType === undefined) {
            commonType = extracted.type;
        }
        else if (commonType !== extracted.type) {
            return undefined;
        }
        values.push(extracted.value);
    }
    return commonType ? { type: commonType, enum: values } : undefined;
}
function extractEnumValues(schema) {
    if (!isRecord(schema)) {
        return undefined;
    }
    if (Array.isArray(schema.enum)) {
        return schema.enum;
    }
    if ("const" in schema) {
        return [schema.const];
    }
    const variants = Array.isArray(schema.anyOf)
        ? schema.anyOf
        : Array.isArray(schema.oneOf)
            ? schema.oneOf
            : undefined;
    if (!variants) {
        return undefined;
    }
    const values = variants.flatMap((variant) => extractEnumValues(variant) ?? []);
    return values.length > 0 ? values : undefined;
}
function extractSingleEnumValue(schema) {
    if (!isRecord(schema)) {
        return undefined;
    }
    const value = "const" in schema
        ? schema.const
        : Array.isArray(schema.enum) && schema.enum.length === 1
            ? schema.enum[0]
            : undefined;
    const type = typeof schema.type === "string" ? schema.type : typeof value;
    return value !== undefined && type !== "undefined" ? { type, value } : undefined;
}
function normalizeType(value) {
    if (!Array.isArray(value)) {
        return value === "null" ? undefined : value;
    }
    const withoutNull = value.filter((entry) => entry !== "null");
    return withoutNull.length === 1 ? withoutNull[0] : withoutNull;
}
function isNullSchema(value) {
    if (!isRecord(value)) {
        return false;
    }
    if (value.type === "null" || value.const === null) {
        return true;
    }
    return Array.isArray(value.enum) && value.enum.length === 1 && value.enum[0] === null;
}
function extendSchemaDefs(defs, schema) {
    const entries = [
        isRecord(schema.$defs) ? schema.$defs : undefined,
        isRecord(schema.definitions) ? schema.definitions : undefined,
    ].filter((entry) => entry !== undefined);
    if (entries.length === 0) {
        return defs;
    }
    const next = defs ? new Map(defs) : new Map();
    for (const entry of entries) {
        for (const [key, value] of Object.entries(entry)) {
            next.set(key, value);
        }
    }
    return next;
}
function tryResolveLocalRef(ref, defs) {
    if (!defs) {
        return undefined;
    }
    const match = /^#\/(?:\$defs|definitions)\/(.+)$/.exec(ref);
    if (!match) {
        return undefined;
    }
    return defs.get(decodeJsonPointerSegment(match[1] ?? ""));
}
function decodeJsonPointerSegment(segment) {
    return segment.replaceAll("~1", "/").replaceAll("~0", "~");
}
function copySchemaMeta(from, to) {
    for (const key of META_KEYS) {
        if (to[key] === undefined && from[key] !== undefined) {
            to[key] = from[key];
        }
    }
}
function isRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
