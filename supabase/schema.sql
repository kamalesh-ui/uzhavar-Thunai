-- Uzhavar Thunai (உழவர் துணை) - Supabase PostgreSQL Schema
-- Run this in the Supabase SQL Editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. User Profiles (linked to Supabase Auth)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('farmer', 'buyer', 'equipment_owner', 'admin')),
    full_name TEXT NOT NULL,
    phone TEXT,
    preferred_language TEXT NOT NULL DEFAULT 'ta' CHECK (preferred_language IN ('ta', 'en')),
    state TEXT NOT NULL DEFAULT 'Tamil Nadu',
    district TEXT,
    village TEXT,
    is_verified BOOLEAN NOT NULL DEFAULT FALSE,
    is_blocked BOOLEAN NOT NULL DEFAULT FALSE,
    user_code TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Prevent duplicate phone numbers across accounts
CREATE UNIQUE INDEX IF NOT EXISTS profiles_phone_unique
    ON public.profiles (phone)
    WHERE phone IS NOT NULL AND phone <> '';

-- 2. Buyer Crop Purchase Requirements
CREATE TABLE IF NOT EXISTS public.buyer_listings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    crop_name TEXT NOT NULL,
    quantity_kg NUMERIC(12, 2) NOT NULL CHECK (quantity_kg > 0),
    offered_price_per_kg NUMERIC(10, 2) NOT NULL CHECK (offered_price_per_kg > 0),
    state TEXT NOT NULL DEFAULT 'Tamil Nadu',
    district TEXT NOT NULL,
    location_area TEXT,
    pickup_available BOOLEAN NOT NULL DEFAULT FALSE,
    conditions TEXT,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'closed')),
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Farmer Enquiries to Buyers
CREATE TABLE IF NOT EXISTS public.enquiries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    listing_id UUID NOT NULL REFERENCES public.buyer_listings(id) ON DELETE CASCADE,
    farmer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    quantity_kg NUMERIC(12, 2) NOT NULL CHECK (quantity_kg > 0),
    message TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Agricultural Market Prices (Cached from Data.gov.in / public sources)
CREATE TABLE IF NOT EXISTS public.market_prices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    crop_name TEXT NOT NULL,
    state TEXT NOT NULL,
    district TEXT NOT NULL,
    market_name TEXT NOT NULL,
    min_price_per_kg NUMERIC(10, 2),
    max_price_per_kg NUMERIC(10, 2),
    modal_price_per_kg NUMERIC(10, 2),
    price_date DATE NOT NULL,
    source TEXT NOT NULL DEFAULT 'data.gov.in',
    fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (crop_name, state, district, market_name, price_date, source)
);

-- 5. Agricultural Equipment Listings
CREATE TABLE IF NOT EXISTS public.equipment_listings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    equipment_type TEXT NOT NULL CHECK (equipment_type IN ('tractor', 'drone', 'harvester', 'rotavator', 'cultivator', 'other')),
    title TEXT NOT NULL,
    description TEXT,
    state TEXT NOT NULL DEFAULT 'Tamil Nadu',
    district TEXT NOT NULL,
    hourly_rate NUMERIC(10, 2) CHECK (hourly_rate IS NULL OR hourly_rate > 0),
    half_day_rate NUMERIC(10, 2) CHECK (half_day_rate IS NULL OR half_day_rate > 0),
    full_day_rate NUMERIC(10, 2) CHECK (full_day_rate IS NULL OR full_day_rate > 0),
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Equipment Rental Requests
CREATE TABLE IF NOT EXISTS public.rental_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    equipment_id UUID NOT NULL REFERENCES public.equipment_listings(id) ON DELETE CASCADE,
    farmer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    rental_type TEXT NOT NULL CHECK (rental_type IN ('hourly', 'half_day', 'full_day')),
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    total_cost NUMERIC(10, 2) NOT NULL CHECK (total_cost >= 0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'rejected', 'cancelled')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK (end_time > start_time)
);

-- 7. Actual Selling Price Submissions & Verification
CREATE TABLE IF NOT EXISTS public.price_submissions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    farmer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    crop_name TEXT NOT NULL,
    quantity_kg NUMERIC(12, 2) NOT NULL CHECK (quantity_kg > 0),
    selling_price_per_kg NUMERIC(10, 2) NOT NULL CHECK (selling_price_per_kg > 0),
    sale_date DATE NOT NULL,
    buyer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    buyer_code TEXT,
    buyer_name TEXT,
    district TEXT,
    evidence_type TEXT NOT NULL DEFAULT 'receipt' CHECK (evidence_type IN ('receipt', 'upi_screenshot', 'handwritten_slip', 'no_bill')),
    evidence_url TEXT,
    farmer_notes TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected', 'flagged')),
    ai_notes TEXT,
    reviewed_by UUID REFERENCES public.profiles(id),
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7b. Verified Actual Selling Prices (stored separately from unverified submissions)
CREATE TABLE IF NOT EXISTS public.verified_prices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    submission_id UUID UNIQUE REFERENCES public.price_submissions(id) ON DELETE SET NULL,
    crop_name TEXT NOT NULL,
    quantity_kg NUMERIC(12, 2) NOT NULL CHECK (quantity_kg > 0),
    selling_price_per_kg NUMERIC(10, 2) NOT NULL CHECK (selling_price_per_kg > 0),
    sale_date DATE NOT NULL,
    district TEXT,
    verified_by UUID REFERENCES public.profiles(id),
    verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. Notifications
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. Buyer / User Complaints (uniquely linked by user_code / buyer_id)
CREATE TABLE IF NOT EXISTS public.complaints (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reported_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    reported_code TEXT,
    reported_name TEXT,
    reason TEXT NOT NULL,
    details TEXT NOT NULL,
    evidence_url TEXT,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewing', 'resolved', 'dismissed')),
    admin_notes TEXT,
    reviewed_by UUID REFERENCES public.profiles(id),
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. Government Schemes & Bank Loans (for Hybrid RAG + Eligibility Engine)
-- Note: pgvector extension is optional on free Supabase; enable if using DB-side vector search.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS public.schemes (
    id TEXT PRIMARY KEY,
    name_en TEXT NOT NULL,
    name_ta TEXT NOT NULL,
    level TEXT NOT NULL CHECK (level IN ('central', 'tamil_nadu', 'bank_loan')),
    category TEXT NOT NULL CHECK (category IN ('income_support', 'loan', 'insurance', 'machinery', 'irrigation', 'solar', 'infrastructure')),
    summary_en TEXT NOT NULL,
    summary_ta TEXT NOT NULL,
    benefits_en TEXT NOT NULL,
    benefits_ta TEXT NOT NULL,
    eligibility_rules JSONB NOT NULL DEFAULT '{}'::jsonb,
    documents_required JSONB NOT NULL DEFAULT '[]'::jsonb,
    application_steps_en JSONB NOT NULL DEFAULT '[]'::jsonb,
    application_steps_ta JSONB NOT NULL DEFAULT '[]'::jsonb,
    official_url TEXT NOT NULL,
    source_name TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==========================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rental_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verified_prices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.complaints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schemes ENABLE ROW LEVEL SECURITY;

-- Profiles: users can read own profile; public can read basic buyer/owner info; users update own
CREATE POLICY "Profiles readable by authenticated" ON public.profiles FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users insert own profile" ON public.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY "Users update own profile" ON public.profiles FOR UPDATE TO authenticated USING (auth.uid() = id);

-- Buyer listings: active listings readable by all; buyers manage their own
CREATE POLICY "Active buyer listings readable" ON public.buyer_listings FOR SELECT USING (status = 'active' OR auth.uid() = buyer_id);
CREATE POLICY "Buyers insert own listings" ON public.buyer_listings FOR INSERT TO authenticated WITH CHECK (auth.uid() = buyer_id);
CREATE POLICY "Buyers update own listings" ON public.buyer_listings FOR UPDATE TO authenticated USING (auth.uid() = buyer_id);

-- Enquiries: farmer or buyer involved can view; farmer inserts
CREATE POLICY "Enquiries visible to participants" ON public.enquiries FOR SELECT TO authenticated USING (auth.uid() = farmer_id OR auth.uid() = buyer_id);
CREATE POLICY "Farmers create enquiries" ON public.enquiries FOR INSERT TO authenticated WITH CHECK (auth.uid() = farmer_id);
CREATE POLICY "Buyers update enquiry status" ON public.enquiries FOR UPDATE TO authenticated USING (auth.uid() = buyer_id);

-- Market prices: readable by everyone
CREATE POLICY "Market prices readable by all" ON public.market_prices FOR SELECT USING (true);

-- Equipment listings: readable by all; owners manage their own
CREATE POLICY "Equipment readable by all" ON public.equipment_listings FOR SELECT USING (true);
CREATE POLICY "Owners insert equipment" ON public.equipment_listings FOR INSERT TO authenticated WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "Owners update equipment" ON public.equipment_listings FOR UPDATE TO authenticated USING (auth.uid() = owner_id);

-- Rental requests: farmer or owner involved can view
CREATE POLICY "Rentals visible to participants" ON public.rental_requests FOR SELECT TO authenticated USING (auth.uid() = farmer_id OR auth.uid() = owner_id);
CREATE POLICY "Farmers create rental requests" ON public.rental_requests FOR INSERT TO authenticated WITH CHECK (auth.uid() = farmer_id);
CREATE POLICY "Owners update rental requests" ON public.rental_requests FOR UPDATE TO authenticated USING (auth.uid() = owner_id OR auth.uid() = farmer_id);

-- Price submissions: farmers see own; verified submissions readable by authenticated
CREATE POLICY "Price submissions readable" ON public.price_submissions FOR SELECT TO authenticated USING (auth.uid() = farmer_id OR status = 'verified');
CREATE POLICY "Farmers insert price submissions" ON public.price_submissions FOR INSERT TO authenticated WITH CHECK (auth.uid() = farmer_id);

-- Verified prices: readable by all authenticated users (separate from unverified submissions)
CREATE POLICY "Verified prices readable by authenticated" ON public.verified_prices FOR SELECT TO authenticated USING (true);

-- Notifications: users see and update their own
CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Users update own notifications" ON public.notifications FOR UPDATE TO authenticated USING (auth.uid() = user_id);

-- Complaints: reporters see and create their own
CREATE POLICY "Users read own complaints" ON public.complaints FOR SELECT TO authenticated USING (auth.uid() = reporter_id);
CREATE POLICY "Users create own complaints" ON public.complaints FOR INSERT TO authenticated WITH CHECK (auth.uid() = reporter_id);

-- Schemes: readable by everyone (official public information)
CREATE POLICY "Schemes readable by all" ON public.schemes FOR SELECT USING (true);

-- ==========================================
-- TABLE GRANTS (needed on newer Supabase projects)
-- ==========================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT SELECT ON public.market_prices, public.buyer_listings, public.equipment_listings TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
