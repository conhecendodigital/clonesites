-- Adicionar colunas de processamento IA na tabela pages
-- Executar no Supabase SQL Editor

ALTER TABLE pages ADD COLUMN IF NOT EXISTS processed boolean DEFAULT false;
ALTER TABLE pages ADD COLUMN IF NOT EXISTS processed_at timestamptz;
