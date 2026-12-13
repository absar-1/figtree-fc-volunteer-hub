export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      volunteer_training_badges: {
        Row: { volunteer_id: string; badge: string; badge_key: string; verified_by: string | null; verified_at: string }
        Insert: never
        Update: never
      }
      profiles: {
        Row: {
          id: string
          full_name: string
          email: string
          role: 'volunteer' | 'coordinator' | 'admin'
          phone: string | null
          email_notifications_enabled: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          full_name: string
          email: string
          role?: 'volunteer' | 'coordinator' | 'admin'
          phone?: string | null
          email_notifications_enabled?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          full_name?: string
          email?: string
          role?: 'volunteer' | 'coordinator' | 'admin'
          phone?: string | null
          email_notifications_enabled?: boolean
          created_at?: string
          updated_at?: string
        }
      }
      locations: {
        Row: {
          id: string
          name: string
          description: string | null
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          description?: string | null
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          description?: string | null
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
      }
      seasons: {
        Row: {
          id: string
          name: string
          start_date: string
          end_date: string
          status: 'upcoming' | 'active' | 'archived'
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          name: string
          start_date: string
          end_date: string
          status?: 'upcoming' | 'active' | 'archived'
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          name?: string
          start_date?: string
          end_date?: string
          status?: 'upcoming' | 'active' | 'archived'
          created_at?: string
          updated_at?: string
        }
      }
      categories: {
        Row: {
          id: string
          name: string
          description: string | null
          is_active: boolean
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: string
          name: string
          description?: string | null
          is_active?: boolean
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: string
          name?: string
          description?: string | null
          is_active?: boolean
          sort_order?: number
          created_at?: string
        }
      }
      opportunities: {
        Row: {
          id: string
          title: string
          description: string | null
          type: 'job' | 'duty'
          category: string
          location_id: string | null
          season_id: string | null
          required_volunteers: number
          maximum_volunteers: number
          due_date: string | null
          start_time: string | null
          end_time: string | null
          estimated_minutes: number | null
          status: 'open' | 'full' | 'cancelled' | 'completed'
          cancellation_deadline: string | null
          enable_waitlist: boolean
          template_id: string | null
          template_date: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          title: string
          description?: string | null
          type: 'job' | 'duty'
          category: string
          location_id?: string | null
          season_id?: string | null
          required_volunteers?: number
          maximum_volunteers: number
          due_date?: string | null
          start_time?: string | null
          end_time?: string | null
          estimated_minutes?: number | null
          status?: 'open' | 'full' | 'cancelled' | 'completed'
          cancellation_deadline?: string | null
          enable_waitlist?: boolean
          template_id?: string | null
          template_date?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          title?: string
          description?: string | null
          type?: 'job' | 'duty'
          category?: string
          location_id?: string | null
          season_id?: string | null
          required_volunteers?: number
          maximum_volunteers?: number
          due_date?: string | null
          start_time?: string | null
          end_time?: string | null
          estimated_minutes?: number | null
          status?: 'open' | 'full' | 'cancelled' | 'completed'
          cancellation_deadline?: string | null
          enable_waitlist?: boolean
          template_id?: string | null
          template_date?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      claims: {
        Row: {
          attendance: 'attended' | 'no_show' | 'legacy_credit' | null
          id: string
          opportunity_id: string
          volunteer_id: string
          status: 'active' | 'cancelled' | 'completed'
          claimed_at: string
          cancelled_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          opportunity_id: string
          volunteer_id: string
          status?: 'active' | 'cancelled' | 'completed'
          claimed_at?: string
          cancelled_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          opportunity_id?: string
          volunteer_id?: string
          status?: 'active' | 'cancelled' | 'completed'
          claimed_at?: string
          cancelled_at?: string | null
          created_at?: string
        }
      }
      volunteer_interests: {
        Row: {
          id: string
          volunteer_id: string
          interest: string
          created_at: string
        }
        Insert: {
          id?: string
          volunteer_id: string
          interest: string
          created_at?: string
        }
        Update: {
          id?: string
          volunteer_id?: string
          interest?: string
          created_at?: string
        }
      }
      waitlist_entries: {
        Row: {
          id: string
          opportunity_id: string
          volunteer_id: string
          position: number
          status: 'waiting' | 'offered' | 'accepted' | 'expired' | 'declined'
          offered_at: string | null
          offer_expires_at: string | null
          responded_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          opportunity_id: string
          volunteer_id: string
          position: number
          status?: 'waiting' | 'offered' | 'accepted' | 'expired' | 'declined'
          offered_at?: string | null
          offer_expires_at?: string | null
          responded_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          opportunity_id?: string
          volunteer_id?: string
          position?: number
          status?: 'waiting' | 'offered' | 'accepted' | 'expired' | 'declined'
          offered_at?: string | null
          offer_expires_at?: string | null
          responded_at?: string | null
          created_at?: string
        }
      }
      email_outbox: {
        Row: {
          id: string
          idempotency_key: string
          to_email: string
          to_name: string | null
          subject: string
          body_html: string
          body_text: string | null
          status: 'pending' | 'sending' | 'sent' | 'failed' | 'dead_letter'
          attempts: number
          max_attempts: number
          last_attempt_at: string | null
          sent_at: string | null
          error_message: string | null
          created_at: string
        }
        Insert: {
          id?: string
          idempotency_key: string
          to_email: string
          to_name?: string | null
          subject: string
          body_html: string
          body_text?: string | null
          status?: 'pending' | 'sending' | 'sent' | 'failed' | 'dead_letter'
          attempts?: number
          max_attempts?: number
          last_attempt_at?: string | null
          sent_at?: string | null
          error_message?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          idempotency_key?: string
          to_email?: string
          to_name?: string | null
          subject?: string
          body_html?: string
          body_text?: string | null
          status?: 'pending' | 'sending' | 'sent' | 'failed' | 'dead_letter'
          attempts?: number
          max_attempts?: number
          last_attempt_at?: string | null
          sent_at?: string | null
          error_message?: string | null
          created_at?: string
        }
      }
      email_preferences: {
        Row: {
          volunteer_id: string
          open_shift_alerts: boolean
          duty_reminders: boolean
          coordinator_gap_alerts: boolean
          updated_at: string
        }
        Insert: {
          volunteer_id: string
          open_shift_alerts?: boolean
          duty_reminders?: boolean
          coordinator_gap_alerts?: boolean
          updated_at?: string
        }
        Update: {
          volunteer_id?: string
          open_shift_alerts?: boolean
          duty_reminders?: boolean
          coordinator_gap_alerts?: boolean
          updated_at?: string
        }
      }
    }
    Views: {
      opportunity_with_counts: {
        Row: {
          id: string
          title: string
          description: string | null
          type: 'job' | 'duty'
          category: string
          location_id: string | null
          season_id: string | null
          required_volunteers: number
          maximum_volunteers: number
          due_date: string | null
          start_time: string | null
          end_time: string | null
          estimated_minutes: number | null
          status: 'open' | 'full' | 'cancelled' | 'completed'
          cancellation_deadline: string | null
          enable_waitlist: boolean
          template_id: string | null
          template_date: string | null
          created_by: string | null
          created_at: string
          updated_at: string
          filled_count: number
          remaining_places: number
          is_understaffed: boolean
          is_full: boolean
          location_name: string | null
          season_name: string | null
          requires_approval: boolean
          coverage_group_id: string | null
          required_badge: string | null
          required_badge_name: string | null
        }
      }
      duty_eligibility: {
        Row: { opportunity_id: string; volunteer_id: string; approved_by: string | null }
      }
      coordinator_opportunity_attendance: {
        Row: { opportunity_id: string; attended: number; no_show: number; pending: number; previously_credited: number }
      }
      coordinator_volunteer_attendance: {
        Row: { volunteer_id: string; attended: number; no_show: number }
      }
      coverage_hour_slots: {
        Row: {
          duty_date: string
          slot_time: string
          slot_at: string
          category: string
          season_id: string | null
          location_id: string | null
          required_count: number
          staffing_count: number
          remaining_gap: number
          is_upcoming: boolean
        }
      }
      coverage_summary: {
        Row: {
          duty_date: string
          hour_slot: number
          location_id: string | null
          location_name: string | null
          total_duties: number
          understaffed_duties: number
          total_gaps: number
          total_volunteers_rostered: number
        }
      }
      my_shifts_view: {
        Row: {
          claim_id: string
          volunteer_id: string
          claim_status: 'active' | 'cancelled' | 'completed'
          claimed_at: string
          cancelled_at: string | null
          opportunity_id: string
          title: string
          description: string | null
          type: 'job' | 'duty'
          category: string
          location_id: string | null
          location_name: string | null
          start_time: string | null
          end_time: string | null
          due_date: string | null
          estimated_minutes: number | null
          required_volunteers: number
          maximum_volunteers: number
          opportunity_status: 'open' | 'full' | 'cancelled' | 'completed'
        }
      }
    }
    Functions: {
      claim_coverage_window: {
        Args: { p_group_id: string; p_start_time: string; p_end_time: string }
        Returns: { success: boolean; error?: string }
      }
      assign_restricted_duty: {
        Args: { p_opportunity_id: string; p_volunteer_id: string }
        Returns: { success: boolean; error?: string }
      }
      set_duty_eligibility: {
        Args: { p_opportunity_id: string; p_volunteer_id: string; p_approved: boolean }
        Returns: { success: boolean; error?: string }
      }
      claim_opportunity: {
        Args: { p_opportunity_id: string }
        Returns: { success: boolean; claim_id?: string; error?: string; message?: string }
      }
      unclaim_opportunity: {
        Args: { p_claim_id: string }
        Returns: { success: boolean; error?: string; message?: string }
      }
      join_waitlist: {
        Args: { p_opportunity_id: string }
        Returns: { success: boolean; position?: number; entry_id?: string; error?: string }
      }
      generate_from_template: {
        Args: { p_template_id: string; p_start_date: string; p_end_date: string }
        Returns: { success: boolean; generated_count?: number; skipped_count?: number; error?: string }
      }
      assign_role: {
        Args: { p_target_user_id: string; p_new_role: string }
        Returns: { success: boolean; message?: string; error?: string }
      }
      record_roster_attendance: {
        Args: { p_claim_id: string; p_attendance: 'attended' | 'no_show' }
        Returns: { success: boolean; error?: string }
      }
      complete_opportunity: {
        Args: { p_opportunity_id: string }
        Returns: { success: boolean; message?: string; error?: string }
      }
      accept_waitlist_offer: {
        Args: { p_entry_id: string }
        Returns: { success: boolean; claim_id?: string; message?: string; error?: string }
      }
      decline_waitlist_offer: {
        Args: { p_entry_id: string }
        Returns: { success: boolean; message?: string; error?: string }
      }
      leave_waitlist: {
        Args: { p_entry_id: string }
        Returns: { success: boolean; message?: string; error?: string }
      }
      unsubscribe_by_token: {
        Args: { p_token: string }
        Returns: { success: boolean; message?: string; error?: string }
      }
    }
  }
}
