-- Add template_id column to sessions table
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS template_id text DEFAULT 'storytelling';
