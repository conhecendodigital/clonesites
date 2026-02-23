-- PageCloner Studio: Pages table
-- Run this SQL in your Supabase SQL Editor

CREATE TABLE IF NOT EXISTS pages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for listing pages ordered by creation date
CREATE INDEX IF NOT EXISTS idx_pages_created_at ON pages (created_at DESC);

-- Create storage bucket (run separately in Supabase dashboard or via API)
-- INSERT INTO storage.buckets (id, name, public) VALUES ('pages-storage', 'pages-storage', false);
