-- ==========================================
-- LABORLINK POSTGRESQL PRODUCTION MIGRATION
-- ==========================================

-- Trigger helper for updating updated_at columns
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = timezone('utc'::text, now());
  RETURN NEW;
END;
$$ language 'plpgsql';

-- 1. Profiles Table (Core User Table)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  role TEXT DEFAULT 'new_user' CHECK (role IN ('labor', 'hirer', 'admin', 'new_user')),
  full_name TEXT,
  name TEXT, -- Legacy compatibility
  email TEXT,
  phone TEXT,
  avatar_url TEXT,
  profile_photo TEXT, -- Legacy compatibility
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TRIGGER trigger_update_profiles_timestamp
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 2. Hirers Table
CREATE TABLE IF NOT EXISTS public.hirers (
  id UUID REFERENCES public.profiles(id) ON DELETE CASCADE PRIMARY KEY,
  company_name TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TRIGGER trigger_update_hirers_timestamp
  BEFORE UPDATE ON public.hirers
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 3. Workers Table
CREATE TABLE IF NOT EXISTS public.workers (
  id UUID REFERENCES public.profiles(id) ON DELETE CASCADE PRIMARY KEY,
  gender TEXT CHECK (gender IN ('Male', 'Female', 'Other')),
  age INTEGER,
  whatsapp TEXT,
  languages TEXT[],
  education TEXT,
  primary_skill TEXT,
  experience INTEGER,
  expected_wage TEXT CHECK (expected_wage IN ('1000–1200', '1200–1400', '1400–1600', '1600–1800', '1800–2000', '2000+')),
  available_hours TEXT,
  description TEXT,
  portfolio_photos TEXT[],
  certifications TEXT[],
  availability_status TEXT DEFAULT 'Available' CHECK (availability_status IN ('Available', 'Busy', 'Already Hired', 'Payment Pending')),
  is_verified BOOLEAN DEFAULT FALSE,
  rating NUMERIC(2,1) DEFAULT 5.0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TRIGGER trigger_update_workers_timestamp
  BEFORE UPDATE ON public.workers
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 4. Worker Groups Table (Teams)
CREATE TABLE IF NOT EXISTS public.worker_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  leader_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  group_name TEXT NOT NULL,
  total_members INTEGER DEFAULT 2,
  group_skill TEXT,
  experience INTEGER,
  expected_charges TEXT CHECK (expected_charges IN ('1000–1200', '1200–1400', '1400–1600', '1600–1800', '1800–2000', '2000+')),
  description TEXT,
  group_photo TEXT,
  portfolio_photos TEXT[],
  availability_status TEXT DEFAULT 'Available' CHECK (availability_status IN ('Available', 'Busy', 'Already Hired', 'Payment Pending')),
  is_verified BOOLEAN DEFAULT FALSE,
  rating NUMERIC(2,1) DEFAULT 5.0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TRIGGER trigger_update_worker_groups_timestamp
  BEFORE UPDATE ON public.worker_groups
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 5. Admins Table
CREATE TABLE IF NOT EXISTS public.admins (
  id UUID REFERENCES public.profiles(id) ON DELETE CASCADE PRIMARY KEY,
  access_level TEXT DEFAULT 'operator',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TRIGGER trigger_update_admins_timestamp
  BEFORE UPDATE ON public.admins
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 6. Locations Table
CREATE TABLE IF NOT EXISTS public.locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  lat NUMERIC(9,6) NOT NULL,
  lng NUMERIC(9,6) NOT NULL,
  city TEXT,
  state TEXT,
  village TEXT,
  pin_code TEXT,
  address TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TRIGGER trigger_update_locations_timestamp
  BEFORE UPDATE ON public.locations
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 7. Jobs Table
CREATE TABLE IF NOT EXISTS public.jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID REFERENCES public.profiles(id),
  hirer_id UUID REFERENCES public.profiles(id),
  description TEXT,
  status TEXT DEFAULT 'Pending' CHECK (status IN ('Pending', 'Accepted', 'Declined', 'Completed')),
  expected_wage TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TRIGGER trigger_update_jobs_timestamp
  BEFORE UPDATE ON public.jobs
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 8. Job Requests Table (Hiring Requests)
CREATE TABLE IF NOT EXISTS public.job_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID REFERENCES public.jobs(id) ON DELETE CASCADE,
  worker_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  hirer_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  hirer_name TEXT,
  hirer_phone TEXT,
  description TEXT,
  status TEXT DEFAULT 'Pending' CHECK (status IN ('Pending', 'Accepted', 'Declined', 'Completed')),
  expected_wage TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TRIGGER trigger_update_job_requests_timestamp
  BEFORE UPDATE ON public.job_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_updated_at();

-- 9. Completed Jobs Table
CREATE TABLE IF NOT EXISTS public.completed_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID REFERENCES public.jobs(id) ON DELETE CASCADE,
  worker_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  hirer_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  completed_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 10. Payments Table
CREATE TABLE IF NOT EXISTS public.payments (
  id TEXT PRIMARY KEY, -- Razorpay/Stripe Transaction ID
  order_id TEXT NOT NULL,
  job_id UUID REFERENCES public.jobs(id) ON DELETE CASCADE,
  hirer_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  worker_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL,
  payment_method TEXT,
  status TEXT DEFAULT 'Pending',
  paid_time TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 11. Ratings Table
CREATE TABLE IF NOT EXISTS public.ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  hirer_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  score INTEGER CHECK (score >= 1 AND score <= 5),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 12. Reviews Table
CREATE TABLE IF NOT EXISTS public.reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INTEGER CHECK (rating >= 1 AND rating <= 5),
  comment TEXT,
  reviewer_name TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 13. Notifications Table
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  type TEXT CHECK (type IN ('job_request', 'hire_confirmation', 'availability_reminder', 'payment_pending', 'payment_success', 'system')),
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 14. Availability Table
CREATE TABLE IF NOT EXISTS public.availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  last_updated TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- 15. Favorites Table
CREATE TABLE IF NOT EXISTS public.favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hirer_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  worker_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL,
  UNIQUE(hirer_id, worker_id)
);

-- 16. Reports Table
CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  worker_name TEXT,
  reason TEXT NOT NULL,
  reporter_name TEXT NOT NULL,
  status TEXT DEFAULT 'Pending' CHECK (status IN ('Pending', 'Resolved')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ==========================================
-- INDEXES FOR PERFORMANCE OPTIMIZATION
-- ==========================================
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_workers_skill ON public.workers(primary_skill);
CREATE INDEX IF NOT EXISTS idx_locations_coords ON public.locations(lat, lng);
CREATE INDEX IF NOT EXISTS idx_job_requests_worker ON public.job_requests(worker_id);
CREATE INDEX IF NOT EXISTS idx_job_requests_hirer ON public.job_requests(hirer_id);
CREATE INDEX IF NOT EXISTS idx_payments_job ON public.payments(job_id);

-- ==========================================
-- ROW LEVEL SECURITY (RLS) & POLICIES
-- ==========================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hirers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.completed_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;

-- Profiles Policies
CREATE POLICY "Allow public read access to profiles" ON public.profiles FOR SELECT USING (true);
CREATE POLICY "Allow users to update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Allow users to insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);

-- Hirers Policies
CREATE POLICY "Allow public read access to hirers" ON public.hirers FOR SELECT USING (true);
CREATE POLICY "Allow hirers to manage own record" ON public.hirers FOR ALL USING (auth.uid() = id);

-- Workers Policies
CREATE POLICY "Allow public read access to workers" ON public.workers FOR SELECT USING (true);
CREATE POLICY "Allow workers to manage own record" ON public.workers FOR ALL USING (auth.uid() = id);

-- Worker Groups Policies
CREATE POLICY "Allow public read access to worker_groups" ON public.worker_groups FOR SELECT USING (true);
CREATE POLICY "Allow leaders to manage own group" ON public.worker_groups FOR ALL USING (auth.uid() = leader_id);

-- Admins Policies
CREATE POLICY "Allow read to admins" ON public.admins FOR SELECT USING (true);
CREATE POLICY "Allow management to admins" ON public.admins FOR ALL USING (auth.uid() = id);

-- Locations Policies
CREATE POLICY "Allow public read access to locations" ON public.locations FOR SELECT USING (true);
CREATE POLICY "Allow users to manage own location" ON public.locations FOR ALL USING (auth.uid() = profile_id);

-- Jobs & Requests Policies
CREATE POLICY "Allow users to read related jobs" ON public.jobs FOR SELECT USING (auth.uid() = worker_id OR auth.uid() = hirer_id);
CREATE POLICY "Allow users to manage related jobs" ON public.jobs FOR ALL USING (auth.uid() = worker_id OR auth.uid() = hirer_id);

CREATE POLICY "Allow users to read related job requests" ON public.job_requests FOR SELECT USING (auth.uid() = worker_id OR auth.uid() = hirer_id);
CREATE POLICY "Allow users to manage related job requests" ON public.job_requests FOR ALL USING (auth.uid() = worker_id OR auth.uid() = hirer_id);

CREATE POLICY "Allow users to read related completed jobs" ON public.completed_jobs FOR SELECT USING (auth.uid() = worker_id OR auth.uid() = hirer_id);
CREATE POLICY "Allow users to manage related completed jobs" ON public.completed_jobs FOR ALL USING (auth.uid() = worker_id OR auth.uid() = hirer_id);

-- Payments Policies
CREATE POLICY "Allow users to read own payments" ON public.payments FOR SELECT USING (auth.uid() = worker_id OR auth.uid() = hirer_id);
CREATE POLICY "Allow hirers to create payments" ON public.payments FOR INSERT WITH CHECK (auth.uid() = hirer_id);

-- Ratings & Reviews Policies
CREATE POLICY "Allow public read access to ratings" ON public.ratings FOR SELECT USING (true);
CREATE POLICY "Allow users to create ratings" ON public.ratings FOR INSERT WITH CHECK (auth.uid() = hirer_id);

CREATE POLICY "Allow public read access to reviews" ON public.reviews FOR SELECT USING (true);
CREATE POLICY "Allow users to create reviews" ON public.reviews FOR INSERT WITH CHECK (true);

-- Notifications Policies
CREATE POLICY "Allow users to manage own notifications" ON public.notifications FOR ALL USING (auth.uid() = user_id);

-- Availability Policies
CREATE POLICY "Allow public read access to availability" ON public.availability FOR SELECT USING (true);
CREATE POLICY "Allow workers to manage own availability" ON public.availability FOR ALL USING (auth.uid() = worker_id);

-- Favorites Policies
CREATE POLICY "Allow users to manage own favorites" ON public.favorites FOR ALL USING (auth.uid() = hirer_id);

-- Reports Policies
CREATE POLICY "Allow users to submit reports" ON public.reports FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow admins to manage reports" ON public.reports FOR ALL USING (EXISTS (SELECT 1 FROM public.admins WHERE id = auth.uid()));

-- ==========================================
-- STORAGE BUCKETS AND STORAGE RLS POLICIES
-- ==========================================

-- Insert storage buckets if they do not exist
INSERT INTO storage.buckets (id, name, public) 
VALUES ('worker_photos', 'worker_photos', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public) 
VALUES ('certificates', 'certificates', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public) 
VALUES ('galleries', 'galleries', true)
ON CONFLICT (id) DO NOTHING;

-- Storage object read access (public)
CREATE POLICY "Allow public read worker_photos" ON storage.objects FOR SELECT USING (bucket_id = 'worker_photos');
CREATE POLICY "Allow public read certificates" ON storage.objects FOR SELECT USING (bucket_id = 'certificates');
CREATE POLICY "Allow public read galleries" ON storage.objects FOR SELECT USING (bucket_id = 'galleries');

-- Storage object write access (authenticated users upload to their folder)
CREATE POLICY "Allow auth upload worker_photos" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'worker_photos');
CREATE POLICY "Allow auth upload certificates" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'certificates');
CREATE POLICY "Allow auth upload galleries" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'galleries');
