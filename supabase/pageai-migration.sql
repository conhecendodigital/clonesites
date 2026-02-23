-- PageAI — Tabelas do banco de dados
-- Executar no Supabase SQL Editor

-- Sessões de criação (onboarding chat)
CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  competitor_url text,
  competitor_html text,
  estrutura jsonb,
  respostas jsonb,
  status text DEFAULT 'analyzing',
  created_at timestamptz DEFAULT now()
);

-- Dropar tabela pages antiga e recriar
DROP TABLE IF EXISTS pages;

CREATE TABLE pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid REFERENCES sessions(id),
  name text DEFAULT 'Minha Página',
  storage_path text,
  published boolean DEFAULT false,
  published_slug text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);
