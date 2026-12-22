-- DEPRECATED legacy helper.
--
-- This file previously executed DROP TABLE IF EXISTS investigators and inserted a
-- plaintext password, which broke login (missing columns / non-bcrypt hash).
--
-- Use db/schema.sql instead (idempotent and non-destructive). This wrapper delegates
-- to it so anyone still running `psql -f db/mulegard.sql` gets the correct schema.
\ir schema.sql
