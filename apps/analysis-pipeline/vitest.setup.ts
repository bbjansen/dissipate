// apps/analysis-pipeline/vitest.setup.ts
//
// Reflect-metadata must be loaded before any TypeORM / NestJS decorator runs.
// The pipeline imports `@dissipate/persistence` entities (PrimaryGeneratedColumn,
// Column, ...) via DatabaseModule -> ENTITIES; without the polyfill,
// `Reflect.metadata(...)` calls inside the decorators throw at module init.
import 'reflect-metadata';
