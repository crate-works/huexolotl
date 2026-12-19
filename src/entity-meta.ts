import { ACCESS_CONTROLS, type AccessControl } from './access/access-control.ts';
import { previewConfig } from './preview-config.ts';

/** What the database index keeps in `Entity.meta` */
export type EntityMeta = { rocrate: unknown; accessControl: AccessControl };

export const accessControlOf = (meta: unknown): AccessControl | undefined => {
  const value = (meta as Partial<EntityMeta> | null)?.accessControl;
  return ACCESS_CONTROLS.find((accessControl) => accessControl === value);
};

export type PreviewConfig = {
  entityTypes: Record<'person' | 'file', readonly string[]>;
  encodingFormat: readonly string[];
};

type JsonObject = Record<string, unknown>;

const objectOf = (value: unknown): JsonObject | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as JsonObject) : undefined;

const idOf = (value: unknown) => {
  if (typeof value === 'string') {
    return value;
  }
  const id = objectOf(value)?.['@id'];
  return typeof id === 'string' ? id : undefined;
};

const mimeTypeOf = (value: unknown) => (typeof value === 'string' ? value.split(';', 1)[0]?.trim().toLowerCase() : undefined);

const typeRuleOf = (entityType: string): keyof PreviewConfig['entityTypes'] | undefined => {
  const className = entityType.slice(Math.max(entityType.lastIndexOf('#'), entityType.lastIndexOf('/')) + 1).toLowerCase();
  if (className === 'person') {
    return 'person';
  }
  if (className === 'file' || className === 'mediaobject') {
    return 'file';
  }
};

export const previewIdOf = (meta: unknown, entityId: string, entityType: string | null, rules: PreviewConfig = previewConfig): string | undefined => {
  if (!entityType) {
    return;
  }
  const rule = typeRuleOf(entityType);
  if (!rule) {
    return;
  }
  const graph = objectOf(objectOf(meta)?.rocrate)?.['@graph'];
  if (!Array.isArray(graph)) {
    return;
  }
  const nodes = graph.map(objectOf).filter((node): node is JsonObject => node !== undefined);
  const root = nodes.find((node) => node['@id'] === entityId);
  if (!root) {
    return;
  }
  const byId = new Map(nodes.map((node) => [node['@id'], node]).filter((entry): entry is [string, JsonObject] => typeof entry[0] === 'string'));
  const allowedFormats = new Set(rules.encodingFormat.map(mimeTypeOf));
  for (const field of rules.entityTypes[rule]) {
    const candidates =
      field === '@id'
        ? [root]
        : [root[field]].flatMap((value) =>
            [value]
              .flat()
              .map((link) => byId.get(idOf(link) ?? ''))
              .filter((node) => node !== undefined),
          );
    for (const candidate of candidates) {
      const formats = [candidate.encodingFormat].flat().map(mimeTypeOf);
      if (formats.some((format) => format !== undefined && allowedFormats.has(format)) && typeof candidate['@id'] === 'string') {
        return candidate['@id'];
      }
    }
  }
};
