export interface JsonSchema {
  name: string;
  strict: boolean;
  schema: {
    type?: string;
    properties?: Record<string, SchemaProperty>;
    required?: string[];
    [key: string]: unknown;
  };
}

interface SchemaProperty {
  type?: string;
  enum?: string[];
  description?: string;
  items?: SchemaProperty;
  properties?: Record<string, SchemaProperty>;
  required?: string[];
  [key: string]: unknown;
}

export interface ValidationResult {
  data: Record<string, unknown> | null;
  error: string | null;
}

export function validateResponse(text: string, schema: JsonSchema): ValidationResult {
  const cleaned = stripMarkdownFences(text);

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    return {
      data: null,
      error: `Invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { data: null, error: 'Response is not a JSON object' };
  }

  const obj = parsed as Record<string, unknown>;
  const errors = validateObject(obj, schema.schema);

  if (errors.length > 0) {
    return { data: null, error: errors.join('; ') };
  }

  return { data: obj, error: null };
}

function validateObject(
  obj: Record<string, unknown>,
  schema: JsonSchema['schema'],
  path = ''
): string[] {
  const errors: string[] = [];

  // Check required fields
  if (schema.required) {
    for (const key of schema.required) {
      if (!(key in obj) || obj[key] === undefined || obj[key] === null) {
        errors.push(`Missing required field: ${path}${key}`);
      }
    }
  }

  // Check property constraints
  if (schema.properties) {
    for (const [key, prop] of Object.entries(schema.properties)) {
      const value = obj[key];
      if (value === undefined || value === null) continue;

      // Enum check
      if (prop.enum && !prop.enum.includes(String(value))) {
        errors.push(
          `Field "${path}${key}" must be one of: ${prop.enum.join(', ')}. Got: "${String(value)}"`
        );
      }

      // Nested object check
      if (
        prop.type === 'object' &&
        prop.properties &&
        typeof value === 'object' &&
        !Array.isArray(value)
      ) {
        const nested = validateObject(
          value as Record<string, unknown>,
          prop as JsonSchema['schema'],
          `${path}${key}.`
        );
        errors.push(...nested);
      }

      // Array check — for object arrays, strip invalid items rather than failing
      if (prop.type === 'array' && prop.items && Array.isArray(value)) {
        if (prop.items.enum) {
          // Enum array — strip invalid values silently
          const validSet = new Set(prop.items.enum);
          obj[key] = (value as string[]).filter((v) => validSet.has(v));
        } else if (prop.items.type === 'object' && prop.items.properties) {
          // Object array — strip items with invalid enum values
          const cleaned: unknown[] = [];
          for (const item of value) {
            if (typeof item === 'object' && item !== null && !Array.isArray(item)) {
              const nested = validateObject(
                item as Record<string, unknown>,
                prop.items as JsonSchema['schema'],
                `${path}${key}[].`
              );
              if (nested.length === 0) {
                cleaned.push(item);
              }
              // Skip invalid items silently — don't fail the whole response
            }
          }
          obj[key] = cleaned;
        }
      }
    }
  }

  return errors;
}

function stripMarkdownFences(text: string): string {
  let cleaned = text.trim();

  // Remove ```json ... ``` or ``` ... ```
  const fenceMatch = cleaned.match(/^```(?:json)?\s*\n?([\s\S]*?)\n?\s*```$/);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }

  return cleaned;
}
