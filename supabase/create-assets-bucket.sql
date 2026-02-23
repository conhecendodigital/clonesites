-- Create pageai-assets bucket for image/video uploads
INSERT INTO storage.buckets (id, name, public)
VALUES ('pageai-assets', 'pageai-assets', true)
ON CONFLICT (id) DO NOTHING;

-- Policy: allow uploads
CREATE POLICY "Allow uploads" ON storage.objects
FOR INSERT WITH CHECK (bucket_id = 'pageai-assets');

-- Policy: public read
CREATE POLICY "Allow public read" ON storage.objects
FOR SELECT USING (bucket_id = 'pageai-assets');
