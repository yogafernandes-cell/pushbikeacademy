-- Migration: Add registration_open column to classes table
-- Purpose: Enable/disable self-registration for classes within a community
-- Note: This migration is idempotent - if column already exists, it will only update the comment

-- Add the column with default false if it doesn't exist yet
-- PostgreSQL 9.6+ supports ADD COLUMN ... IF NOT EXISTS in some versions, 
-- but for broader compatibility we use a conditional approach
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'classes' AND column_name = 'registration_open'
    ) THEN
        -- Column doesn't exist, add it
        ALTER TABLE public.classes
        ADD COLUMN registration_open boolean NOT NULL DEFAULT false;
        
        -- Add column comment
        COMMENT ON COLUMN public.classes.registration_open IS 'Menentukan apakah kelas membuka pendaftaran mandiri (Free Trial/Regular)';
    ELSE
        -- Column already exists, just update the comment if needed
        -- Check if comment exists, if not add it
        IF NOT EXISTS (
            SELECT 1 FROM pg_description WHERE objoid = 'classes'::regclass AND objsubid = (SELECT ordinal_position FROM information_schema.columns WHERE table_name = 'classes' AND column_name = 'registration_open')
        ) THEN
            COMMENT ON COLUMN public.classes.registration_open IS 'Menentukan apakah kelas membuka pendaftaran mandiri (Free Trial/Regular)';
        END IF;
    END IF;
END $$;