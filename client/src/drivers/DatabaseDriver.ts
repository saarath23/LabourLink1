// Live Supabase Database Driver for LaborLink
// This class replaces localStorage mocks with actual Supabase client integrations.
import { supabase } from '../lib/supabase';

export const REQUIRE_ADMIN_APPROVAL = import.meta.env.VITE_REQUIRE_ADMIN_APPROVAL === 'true';

export interface LocationData {
  lat: number;
  lng: number;
  city: string;
  state: string;
  village?: string;
  pinCode: string;
  address?: string;
}

export interface WorkerProfile {
  id: string;
  name: string;
  gender: 'Male' | 'Female' | 'Other';
  age: number;
  profilePhoto: string;
  phone: string;
  whatsapp: string;
  email?: string;
  languages: string[];
  education?: string;
  primarySkill: string;
  experience: number;
  expectedWage: '1000–1200' | '1200–1400' | '1400–1600' | '1600–1800' | '1800–2000' | '2000+';
  availableHours: string;
  description: string;
  portfolioPhotos: string[];
  certifications?: string[];
  location: LocationData;
  availabilityStatus: 'Available' | 'Busy' | 'Already Hired' | 'Payment Pending';
  isVerified: boolean;
  isGroup: boolean;
  rating: number;
  groupDetails?: {
    groupName: string;
    totalMembers: number;
  };
}

export interface JobRequest {
  id: string;
  workerId: string;
  hirerId: string;
  hirerName: string;
  hirerPhone: string;
  description: string;
  status: 'Pending' | 'Accepted' | 'Declined' | 'Completed';
  expectedWage: string;
  createdAt: string;
}

export interface Review {
  id: string;
  workerId: string;
  rating: number;
  comment: string;
  reviewerName: string;
  createdAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  message: string;
  type: 'job_request' | 'hire_confirmation' | 'availability_reminder' | 'payment_pending' | 'payment_success' | 'system';
  isRead: boolean;
  createdAt: string;
}

export interface UserReport {
  id: string;
  workerId: string;
  workerName: string;
  reason: string;
  reporterName: string;
  status: 'Pending' | 'Resolved';
  createdAt: string;
}

export interface PaymentDetails {
  id: string;
  orderId: string;
  jobId: string;
  hirerId: string;
  workerId: string;
  amount: number;
  paymentMethod: string;
  status: string;
  paidTime: string;
}

// Seeding standard workers in case database is empty
const seedDatabaseIfEmpty = async () => {
  try {
    const { count, error } = await supabase
      .from('profiles')
      .select('*', { count: 'exact', head: true });
    
    if (error) {
      console.warn("Could not check if database is seeded:", error.message);
      return;
    }

    if (count === 0) {
      console.log("Database is empty. Seeding demo profiles...");
      
      // Since demo seeding requires creating auth users, we will let normal registers handle it.
      // However, we will log in and create profiles on the fly during registration.
    }
  } catch (e) {
    console.error("Auto seeding check failed", e);
  }
};

seedDatabaseIfEmpty();

export const DatabaseDriver = {
  REQUIRE_ADMIN_APPROVAL,
  // Subscribe to real-time events via Supabase Realtime Channels
  subscribe: (callback: (event: { type: string; data: any }) => void) => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      callback({ type: 'AUTH_STATE_CHANGED', data: { event, session } });
    });

    const channelName = `db-changes-${Math.random().toString(36).substring(2, 9)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'workers' },
        (payload) => {
          callback({ type: 'WORKER_STATUS_UPDATED', data: payload.new });
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'job_requests' },
        (payload) => {
          callback({ type: 'JOB_REQUEST_CREATED', data: payload.new });
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'job_requests' },
        (payload) => {
          callback({ type: 'JOB_STATUS_UPDATED', data: payload.new });
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications' },
        (payload) => {
          callback({ type: 'NOTIFICATION_RECEIVED', data: payload.new });
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'reviews' },
        (payload) => {
          callback({ type: 'REVIEW_SUBMITTED', data: payload.new });
        }
      )
      .subscribe();

    return () => {
      subscription.unsubscribe();
      supabase.removeChannel(channel);
    };
  },

  // ---------------- WORKERS & GROUPS API ----------------

  getWorkers: async (): Promise<WorkerProfile[]> => {
    try {
      console.log("DATABASE_PIPELINE: Executing profiles select query with workers, worker_groups, and locations joins.");
      console.log("DATABASE_PIPELINE: Query criteria: Select all profiles, left join workers, left join worker_groups, left join locations.");

      const { data, error } = await supabase
        .from('profiles')
        .select(`
          id,
          name,
          email,
          profile_photo,
          phone,
          role,
          workers (
            gender,
            age,
            whatsapp,
            languages,
            education,
            primary_skill,
            experience,
            expected_wage,
            available_hours,
            description,
            portfolio_photos,
            certifications,
            availability_status,
            is_verified,
            rating
          ),
          worker_groups (
            group_name,
            total_members,
            group_skill,
            experience,
            expected_charges,
            description,
            group_photo,
            portfolio_photos,
            availability_status,
            is_verified,
            rating
          ),
          locations (
            lat,
            lng,
            city,
            state,
            village,
            pin_code,
            address
          )
        `);

      if (error) {
        console.error("DATABASE_PIPELINE ERROR: Supabase profiles select failed:", error);
        throw error;
      }

      console.log("DATABASE_PIPELINE: Workers returned by Supabase:", data);

      if (!data || data.length === 0) {
        console.warn("DATABASE_PIPELINE WARNING: Supabase returned zero rows. Performing RLS/join diagnostics.");
        const { data: rawProfiles, error: pError } = await supabase.from('profiles').select('id');
        console.log("DATABASE_PIPELINE DIAGNOSTICS: Profiles select check count:", rawProfiles?.length || 0, "error:", pError);
        return [];
      }

      const workersList: WorkerProfile[] = [];

      data.forEach((p: any) => {
        const isGroup = p.worker_groups && p.worker_groups.length > 0;
        const workerData = p.workers && p.workers[0];
        const groupData = p.worker_groups && p.worker_groups[0];
        const loc = p.locations && p.locations[0];

        if (!loc) {
          console.log(`DATABASE_PIPELINE MAPPING SKIP: Profile ID ${p.id} (${p.name || 'Unnamed'}) has no associated location coordinates row.`);
          return;
        }
        if (!workerData && !groupData) {
          console.log(`DATABASE_PIPELINE MAPPING SKIP: Profile ID ${p.id} (${p.name || 'Unnamed'}) has no associated workers or worker_groups metadata records.`);
          return;
        }

        if (isGroup && groupData) {
          workersList.push({
            id: p.id,
            name: groupData.group_name,
            gender: 'Male', // Default placeholder
            age: 30,
            profilePhoto: groupData.group_photo || p.profile_photo || '',
            phone: p.phone || '',
            whatsapp: p.phone || '',
            email: p.email,
            languages: ['Telugu', 'Hindi'],
            education: 'None',
            primarySkill: groupData.group_skill,
            experience: groupData.experience,
            expectedWage: groupData.expected_charges,
            availableHours: '08:00 AM - 06:00 PM',
            description: groupData.description || '',
            portfolioPhotos: groupData.portfolio_photos || [],
            certifications: [],
            location: {
              lat: Number(loc.lat),
              lng: Number(loc.lng),
              city: loc.city,
              state: loc.state,
              village: loc.village,
              pinCode: loc.pin_code,
              address: loc.address
            },
            availabilityStatus: groupData.availability_status || 'Available',
            isVerified: groupData.is_verified || false,
            isGroup: true,
            rating: Number(groupData.rating) || 5.0,
            groupDetails: {
              groupName: groupData.group_name,
              totalMembers: groupData.total_members
            }
          });
        } else if (workerData) {
          workersList.push({
            id: p.id,
            name: p.name,
            gender: workerData.gender,
            age: workerData.age,
            profilePhoto: p.profile_photo || '',
            phone: p.phone || '',
            whatsapp: workerData.whatsapp || p.phone || '',
            email: p.email,
            languages: workerData.languages || [],
            education: workerData.education,
            primarySkill: workerData.primary_skill,
            experience: workerData.experience,
            expectedWage: workerData.expected_wage,
            availableHours: workerData.available_hours || '',
            description: workerData.description || '',
            portfolioPhotos: workerData.portfolio_photos || [],
            certifications: workerData.certifications || [],
            location: {
              lat: Number(loc.lat),
              lng: Number(loc.lng),
              city: loc.city,
              state: loc.state,
              village: loc.village,
              pinCode: loc.pin_code,
              address: loc.address
            },
            availabilityStatus: workerData.availability_status || 'Available',
            isVerified: workerData.is_verified || false,
            isGroup: false,
            rating: Number(workerData.rating) || 5.0
          });
        }
      });

      return workersList;
    } catch (e) {
      console.error("Error fetching workers from Supabase:", e);
      return [];
    }
  },

  getWorkerById: async (id: string): Promise<WorkerProfile | undefined> => {
    const list = await DatabaseDriver.getWorkers();
    return list.find(w => w.id === id);
  },

  registerHirer: async (userId: string): Promise<boolean> => {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ role: 'hirer' })
        .eq('id', userId);

      if (error) throw error;
      return true;
    } catch (e) {
      console.error("Error registering hirer:", e);
      return false;
    }
  },

  registerWorker: async (
    userId: string,
    worker: Omit<WorkerProfile, 'id' | 'availabilityStatus' | 'isVerified' | 'rating'>
  ): Promise<boolean> => {
    try {
      // Step 1: Update profiles role
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          name: worker.name,
          phone: worker.phone,
          profile_photo: worker.profilePhoto,
          role: 'labor'
        })
        .eq('id', userId);

      if (profileError) throw profileError;

      // Step 2: Insert or update worker/group details
      if (worker.isGroup && worker.groupDetails) {
        const { error: groupError } = await supabase
          .from('worker_groups')
          .insert({
            leader_id: userId,
            group_name: worker.groupDetails.groupName,
            total_members: worker.groupDetails.totalMembers,
            group_skill: worker.primarySkill,
            experience: worker.experience,
            expected_charges: worker.expectedWage,
            description: worker.description,
            group_photo: worker.profilePhoto,
            portfolio_photos: worker.portfolioPhotos,
            availability_status: 'Available',
            is_verified: !REQUIRE_ADMIN_APPROVAL
          });

        if (groupError) throw groupError;
      } else {
        const { error: workerError } = await supabase
          .from('workers')
          .insert({
            id: userId,
            gender: worker.gender,
            age: worker.age,
            whatsapp: worker.whatsapp,
            languages: worker.languages,
            education: worker.education,
            primary_skill: worker.primarySkill,
            experience: worker.experience,
            expected_wage: worker.expectedWage,
            available_hours: worker.availableHours,
            description: worker.description,
            portfolio_photos: worker.portfolioPhotos,
            certifications: worker.certifications || [],
            availability_status: 'Available',
            is_verified: !REQUIRE_ADMIN_APPROVAL
          });

        if (workerError) throw workerError;
      }

      // Step 3: Insert location coords
      const { error: locationError } = await supabase
        .from('locations')
        .insert({
          profile_id: userId,
          lat: worker.location.lat,
          lng: worker.location.lng,
          city: worker.location.city,
          state: worker.location.state,
          village: worker.location.village || '',
          pin_code: worker.location.pinCode,
          address: worker.location.address || ''
        });

      if (locationError) throw locationError;

      return true;
    } catch (e) {
      console.error("Error registering worker in Supabase:", e);
      return false;
    }
  },

  updateWorkerAvailability: async (workerId: string, status: 'Available' | 'Busy' | 'Already Hired' | 'Payment Pending', isGroup: boolean): Promise<boolean> => {
    try {
      if (isGroup) {
        const { error } = await supabase
          .from('worker_groups')
          .update({ availability_status: status })
          .eq('leader_id', workerId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('workers')
          .update({ availability_status: status })
          .eq('id', workerId);
        if (error) throw error;
      }

      // Record to log table
      await supabase
        .from('availability')
        .insert({ worker_id: workerId, status });

      return true;
    } catch (e) {
      console.error("Error updating worker availability in Supabase:", e);
      return false;
    }
  },

  updateWorkerVerification: async (workerId: string, isVerified: boolean, isGroup: boolean): Promise<boolean> => {
    try {
      if (isGroup) {
        const { error } = await supabase
          .from('worker_groups')
          .update({ is_verified: isVerified })
          .eq('leader_id', workerId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('workers')
          .update({ is_verified: isVerified })
          .eq('id', workerId);
        if (error) throw error;
      }
      return true;
    } catch (e) {
      console.error("Error updating worker verification in Supabase:", e);
      return false;
    }
  },

  deleteWorker: async (workerId: string): Promise<boolean> => {
    try {
      const { error } = await supabase
        .from('profiles')
        .delete()
        .eq('id', workerId);

      if (error) throw error;
      return true;
    } catch (e) {
      console.error("Error deleting worker in Supabase:", e);
      return false;
    }
  },

  // ---------------- HIRING FLOW / JOBS ----------------

  getJobRequests: async (): Promise<JobRequest[]> => {
    try {
      const { data, error } = await supabase
        .from('job_requests')
        .select('*');

      if (error) throw error;
      if (!data) return [];

      return data.map((r: any) => ({
        id: r.id,
        workerId: r.worker_id,
        hirerId: r.hirer_id,
        hirerName: r.hirer_name || '',
        hirerPhone: r.hirer_phone || '',
        description: r.description || '',
        status: r.status,
        expectedWage: r.expected_wage,
        createdAt: r.created_at
      }));
    } catch (e) {
      console.error("Error fetching jobs from Supabase:", e);
      return [];
    }
  },

  createJobRequest: async (
    workerId: string,
    hirerId: string,
    hirerName: string,
    hirerPhone: string,
    description: string,
    expectedWage: string,
    isGroup: boolean
  ): Promise<JobRequest | null> => {
    try {
      // Step 1: Create a Job
      const { data: jobData, error: jobError } = await supabase
        .from('jobs')
        .insert({
          worker_id: workerId,
          hirer_id: hirerId,
          description,
          status: 'Pending',
          expected_wage: expectedWage
        })
        .select()
        .single();

      if (jobError) throw jobError;

      // Step 2: Create a Job Request
      const { data: reqData, error: reqError } = await supabase
        .from('job_requests')
        .insert({
          job_id: jobData.id,
          worker_id: workerId,
          hirer_id: hirerId,
          hirer_name: hirerName,
          hirer_phone: hirerPhone,
          description,
          status: 'Pending',
          expected_wage: expectedWage
        })
        .select()
        .single();

      if (reqError) throw reqError;

      // Step 3: Set Worker Status to Busy
      await DatabaseDriver.updateWorkerAvailability(workerId, 'Busy', isGroup);

      // Create notification
      await DatabaseDriver.createNotification(
        workerId,
        `New Job Request from ${hirerName}: "${description.substring(0, 40)}..."`,
        'job_request'
      );

      return {
        id: reqData.id,
        workerId: reqData.worker_id,
        hirerId: reqData.hirer_id,
        hirerName: reqData.hirer_name,
        hirerPhone: reqData.hirer_phone,
        description: reqData.description,
        status: reqData.status,
        expectedWage: reqData.expected_wage,
        createdAt: reqData.created_at
      };
    } catch (e) {
      console.error("Error creating job request in Supabase:", e);
      return null;
    }
  },

  updateJobStatus: async (
    requestId: string,
    status: 'Accepted' | 'Declined' | 'Completed',
    workerId: string,
    hirerId: string,
    isGroup: boolean
  ): Promise<boolean> => {
    try {
      // Step 1: Update job request status
      const { data: request, error: requestError } = await supabase
        .from('job_requests')
        .update({ status })
        .eq('id', requestId)
        .select()
        .single();

      if (requestError) throw requestError;

      // Step 2: Update job table status
      if (request.job_id) {
        await supabase
          .from('jobs')
          .update({ status })
          .eq('id', request.job_id);
      }

      if (status === 'Accepted') {
        // Status becomes 'Already Hired'
        await DatabaseDriver.updateWorkerAvailability(workerId, 'Already Hired', isGroup);
        await DatabaseDriver.createNotification(
          hirerId,
          `Worker accepted your job request! Status: Hired.`,
          'hire_confirmation'
        );
      } else if (status === 'Declined') {
        // Status goes back to 'Available'
        await DatabaseDriver.updateWorkerAvailability(workerId, 'Available', isGroup);
        await DatabaseDriver.createNotification(
          hirerId,
          `Worker declined your job request.`,
          'system'
        );
      } else if (status === 'Completed') {
        // Trigger Payment Pending state
        await DatabaseDriver.updateWorkerAvailability(workerId, 'Payment Pending', isGroup);
        await DatabaseDriver.createNotification(
          hirerId,
          `Work marked completed. Payment of ${request.expected_wage} is now pending.`,
          'payment_pending'
        );
      }

      return true;
    } catch (e) {
      console.error("Error updating job status in Supabase:", e);
      return false;
    }
  },

  // ---------------- NOTIFICATIONS ----------------

  getNotifications: async (userId: string): Promise<Notification[]> => {
    try {
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (!data) return [];

      return data.map((n: any) => ({
        id: n.id,
        userId: n.user_id,
        message: n.message,
        type: n.type,
        isRead: n.is_read,
        createdAt: n.created_at
      }));
    } catch (e) {
      console.error("Error fetching notifications from Supabase:", e);
      return [];
    }
  },

  createNotification: async (userId: string, message: string, type: Notification['type']): Promise<boolean> => {
    try {
      const { error } = await supabase
        .from('notifications')
        .insert({
          user_id: userId,
          message,
          type,
          is_read: false
        });

      if (error) throw error;
      return true;
    } catch (e) {
      console.error("Error writing notification to Supabase:", e);
      return false;
    }
  },

  markNotificationsAsRead: async (userId: string): Promise<void> => {
    try {
      await supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', userId);
    } catch (e) {
      console.error("Error reading notifications in Supabase:", e);
    }
  },

  // ---------------- REVIEWS & RATINGS ----------------

  getReviews: async (workerId: string): Promise<Review[]> => {
    try {
      const { data, error } = await supabase
        .from('reviews')
        .select('*')
        .eq('worker_id', workerId)
        .order('created_at', { ascending: false });

      if (error) throw error;
      if (!data) return [];

      return data.map((r: any) => ({
        id: r.id,
        workerId: r.worker_id,
        rating: r.rating,
        comment: r.comment,
        reviewerName: r.reviewer_name,
        createdAt: r.created_at
      }));
    } catch (e) {
      console.error("Error fetching reviews from Supabase:", e);
      return [];
    }
  },

  submitReview: async (workerId: string, rating: number, comment: string, reviewerName: string, isGroup: boolean): Promise<boolean> => {
    try {
      const { error: reviewError } = await supabase
        .from('reviews')
        .insert({
          worker_id: workerId,
          rating,
          comment,
          reviewer_name: reviewerName
        });

      if (reviewError) throw reviewError;

      // Update worker average rating
      const reviews = await DatabaseDriver.getReviews(workerId);
      const avgRating = reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
      const finalRating = parseFloat(avgRating.toFixed(1));

      if (isGroup) {
        await supabase
          .from('worker_groups')
          .update({ rating: finalRating })
          .eq('leader_id', workerId);
      } else {
        await supabase
          .from('workers')
          .update({ rating: finalRating })
          .eq('id', workerId);
      }

      return true;
    } catch (e) {
      console.error("Error submitting review to Supabase:", e);
      return false;
    }
  },

  // ---------------- REPORTS ----------------

  getReports: async (): Promise<UserReport[]> => {
    try {
      const { data, error } = await supabase
        .from('reports')
        .select('*');

      if (error) throw error;
      if (!data) return [];

      return data.map((r: any) => ({
        id: r.id,
        workerId: r.worker_id,
        workerName: r.worker_name || 'Unknown',
        reason: r.reason,
        reporterName: r.reporter_name,
        status: r.status,
        createdAt: r.created_at || new Date().toISOString()
      }));
    } catch (e) {
      console.error("Error fetching reports from Supabase:", e);
      return [];
    }
  },

  submitReport: async (workerId: string, workerName: string, reason: string, reporterName: string): Promise<boolean> => {
    try {
      const { error } = await supabase
        .from('reports')
        .insert({
          worker_id: workerId,
          worker_name: workerName,
          reason,
          reporter_name: reporterName,
          status: 'Pending'
        });

      if (error) throw error;
      return true;
    } catch (e) {
      console.error("Error writing report to Supabase:", e);
      return false;
    }
  },

  resolveReport: async (reportId: string): Promise<boolean> => {
    try {
      const { error } = await supabase
        .from('reports')
        .update({ status: 'Resolved' })
        .eq('id', reportId);

      if (error) throw error;
      return true;
    } catch (e) {
      console.error("Error resolving report in Supabase:", e);
      return false;
    }
  },

  // ---------------- PAYMENTS API ----------------

  getPayments: async (): Promise<PaymentDetails[]> => {
    try {
      const { data, error } = await supabase
        .from('payments')
        .select('*');

      if (error) throw error;
      if (!data) return [];

      return data.map((p: any) => ({
        id: p.id,
        orderId: p.order_id,
        jobId: p.job_id,
        hirerId: p.hirer_id,
        workerId: p.worker_id,
        amount: Number(p.amount),
        paymentMethod: p.payment_method,
        status: p.status,
        paidTime: p.paid_time
      }));
    } catch (e) {
      console.error("Error fetching payments from Supabase:", e);
      return [];
    }
  },

  recordPayment: async (payment: PaymentDetails, isGroup: boolean): Promise<boolean> => {
    try {
      // Step 1: Insert payment detail row
      const { error: payError } = await supabase
        .from('payments')
        .insert({
          id: payment.id,
          order_id: payment.orderId,
          job_id: payment.jobId,
          hirer_id: payment.hirerId,
          worker_id: payment.workerId,
          amount: payment.amount,
          payment_method: payment.paymentMethod,
          status: payment.status
        });

      if (payError) throw payError;

      // Step 2: Make worker Available again
      await DatabaseDriver.updateWorkerAvailability(payment.workerId, 'Available', isGroup);

      // Create success notifications
      await DatabaseDriver.createNotification(
        payment.workerId,
        `Payment of ₹${payment.amount} successful! You are now Available again.`,
        'payment_success'
      );
      await DatabaseDriver.createNotification(
        payment.hirerId,
        `Payment of ₹${payment.amount} to worker recorded successfully.`,
        'system'
      );

      return true;
    } catch (e) {
      console.error("Error writing payment to Supabase:", e);
      return false;
    }
  },

  // ---------------- AUTHENTICATION SESSIONS ----------------





  getCurrentSession: async () => {
    try {


      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return null;

      let profile: any = null;
      let retries = 3;
      while (retries > 0) {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .single();

        if (!error) {
          profile = data;
          break;
        }

        if (error.code === 'PGRST116') {
          // Row not found - create profile
          try {
            profile = await DatabaseDriver.createProfileForUser(session.user);
            break;
          } catch (createErr) {
            console.error("Profile creation error:", createErr);
            // Check if profile was actually created by parallel thread
            const { data: retryData } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', session.user.id)
              .single();
            if (retryData) {
              profile = retryData;
              break;
            }
          }
        }

        console.warn(`Profile query failed (code ${error.code}). Retrying... ${retries} left`);
        retries--;
        if (retries > 0) {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
      }

      if (!profile) {
        profile = { id: session.user.id, role: 'new_user' };
      }

      return {
        id: session.user.id,
        email: session.user.email,
        phone: session.user.phone,
        role: profile.role || 'new_user',
        name: profile.name || profile.full_name || session.user.user_metadata.full_name || 'Guest User',
        profilePhoto: profile.profile_photo || profile.avatar_url || session.user.user_metadata.avatar_url
      };
    } catch (e) {
      console.error("Error in getCurrentSession:", e);
      return null;
    }
  },

  createProfileForUser: async (user: any): Promise<any> => {
    const allPossibleData: any = {
      id: user.id,
      role: 'new_user',
      name: user.user_metadata.full_name || 'Guest User',
      full_name: user.user_metadata.full_name || 'Guest User',
      email: user.email,
      profile_photo: user.user_metadata.avatar_url,
      avatar_url: user.user_metadata.avatar_url,
      phone: user.phone || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    let payload = { ...allPossibleData };
    const maxRetries = 10;
    for (let i = 0; i < maxRetries; i++) {
      const { data, error } = await supabase
        .from('profiles')
        .insert(payload)
        .select()
        .single();

      if (!error) {
        return data || payload;
      }

      // Check if error is undefined_column (Postgres error 42703)
      if (error.code === '42703') {
        const match = error.message.match(/column "(.*?)"/);
        if (match && match[1]) {
          const badColumn = match[1];
          delete payload[badColumn];
          continue; // retry
        }
      }

      // PGRST205 is relation not found
      if (error.code === 'PGRST205') {
        console.warn("Profiles table relation not found. Auto-creation skipped.");
        return null;
      }

      throw error;
    }
    throw new Error("Failed to insert profile after multiple column retries.");
  },

  logout: async () => {
    localStorage.removeItem('laborlink_admin_session');
    localStorage.removeItem('laborlink_session_bypass');
    await supabase.auth.signOut();
  }
};
