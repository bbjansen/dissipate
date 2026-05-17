// apps/api/src/app/modules/enterprise/stix/stix-types.ts
export interface StixBundle {
  type: 'bundle';
  id: string;
  objects: StixObject[];
}
export type StixObject = Record<string, unknown>;
