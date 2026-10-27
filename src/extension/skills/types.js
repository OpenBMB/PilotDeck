/**
 * Public protocol types for the skill manager. These types are shared
 * between the gateway, its remote clients (UI server bridge), and any
 * future SDK consumer. They intentionally avoid leaking absolute paths
 * to outside callers — every operation is addressed by `(scope, slug)`
 * and the manager itself owns the path layout under `~/.pilotdeck/skills/`
 * and `<projectRoot>/.pilotdeck/skills/`.
 */
export {};
