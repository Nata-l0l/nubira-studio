-- Nubira Studio: individual design settings per site. Additive and non-destructive.
ALTER TABLE sites ADD COLUMN design_json TEXT NOT NULL DEFAULT '{}';
