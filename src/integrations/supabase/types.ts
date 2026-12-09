export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      attendance_records: {
        Row: {
          created_at: string
          explanation: string | null
          id: string
          lesson_id: string
          status: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          explanation?: string | null
          id?: string
          lesson_id: string
          status: string
          student_id: string
        }
        Update: {
          created_at?: string
          explanation?: string | null
          id?: string
          lesson_id?: string
          status?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: true
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_reads: {
        Row: {
          conversation_id: string
          last_read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id: string
          last_read_at?: string
          user_id: string
        }
        Update: {
          conversation_id?: string
          last_read_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_reads_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversation_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          kind: string
          parent_id: string | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          parent_id?: string | null
          student_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          parent_id?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "parents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "conversations_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      course_modules: {
        Row: {
          course_id: string
          created_at: string
          id: string
          position: number
          title: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          created_at?: string
          id?: string
          position?: number
          title: string
        }
        Update: {
          course_id?: string
          created_at?: string
          id?: string
          position?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_modules_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      course_topics: {
        Row: {
          created_at: string
          id: string
          module_id: string
          position: number
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          module_id: string
          position?: number
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          module_id?: string
          position?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "course_topics_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "course_modules"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          active: boolean
          category: string
          color: string
          created_at: string
          description: string
          difficulty_level: string
          estimated_hours: number
          id: string
          image_url: string | null
          learning_objectives: string[]
          name: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          category?: string
          color?: string
          created_at?: string
          description?: string
          difficulty_level?: string
          estimated_hours?: number
          id?: string
          image_url?: string | null
          learning_objectives?: string[]
          name: string
        }
        Update: {
          active?: boolean
          category?: string
          color?: string
          created_at?: string
          description?: string
          difficulty_level?: string
          estimated_hours?: number
          id?: string
          image_url?: string | null
          learning_objectives?: string[]
          name?: string
        }
        Relationships: []
      }
      family_invitations: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          parent_id: string | null
          revoked_at: string | null
          role: Database["public"]["Enums"]["app_role"]
          student_id: string | null
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by: string
          parent_id?: string | null
          revoked_at?: string | null
          role: Database["public"]["Enums"]["app_role"]
          student_id?: string | null
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          parent_id?: string | null
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          student_id?: string | null
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "family_invitations_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_invitations_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "parents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "family_invitations_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      homework: {
        Row: {
          attachments: NonNullable<Json>
          created_at: string
          description: string
          due_at: string | null
          external_links: string[]
          id: string
          instructions: string
          lesson_id: string | null
          reviewed_at: string | null
          status: string
          student_id: string
          teacher_feedback: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attachments?: NonNullable<Json>
          created_at?: string
          description?: string
          due_at?: string | null
          external_links?: string[]
          id?: string
          instructions?: string
          lesson_id?: string | null
          reviewed_at?: string | null
          status?: string
          student_id: string
          teacher_feedback?: string
          title: string
          updated_at?: string
        }
        Update: {
          attachments?: NonNullable<Json>
          created_at?: string
          description?: string
          due_at?: string | null
          external_links?: string[]
          id?: string
          instructions?: string
          lesson_id?: string | null
          reviewed_at?: string | null
          status?: string
          student_id?: string
          teacher_feedback?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "homework_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "homework_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      homework_submissions: {
        Row: {
          comments: string | null
          files: NonNullable<Json>
          homework_id: string
          id: string
          links: string[]
          student_id: string
          submitted_at: string
        }
        ComputedFields: never
        Insert: {
          comments?: string | null
          files?: NonNullable<Json>
          homework_id: string
          id?: string
          links?: string[]
          student_id: string
          submitted_at?: string
        }
        Update: {
          comments?: string | null
          files?: NonNullable<Json>
          homework_id?: string
          id?: string
          links?: string[]
          student_id?: string
          submitted_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "homework_submissions_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "homework"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "homework_submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_change_history: {
        Row: {
          action: string
          actor_id: string | null
          actor_role: Database["public"]["Enums"]["app_role"]
          created_at: string
          id: string
          lesson_id: string
          new_start_at: string | null
          note: string | null
          previous_start_at: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_role: Database["public"]["Enums"]["app_role"]
          created_at?: string
          id?: string
          lesson_id: string
          new_start_at?: string | null
          note?: string | null
          previous_start_at?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_role?: Database["public"]["Enums"]["app_role"]
          created_at?: string
          id?: string
          lesson_id?: string
          new_start_at?: string | null
          note?: string | null
          previous_start_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lesson_change_history_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_packages: {
        Row: {
          complimentary: boolean
          created_at: string
          currency: string
          expiration_date: string | null
          id: string
          lessons_purchased: number
          name: string
          payment_status: string
          price: number
          purchase_date: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          complimentary?: boolean
          created_at?: string
          currency?: string
          expiration_date?: string | null
          id?: string
          lessons_purchased: number
          name: string
          payment_status?: string
          price?: number
          purchase_date?: string
          student_id: string
        }
        Update: {
          complimentary?: boolean
          created_at?: string
          currency?: string
          expiration_date?: string | null
          id?: string
          lessons_purchased?: number
          name?: string
          payment_status?: string
          price?: number
          purchase_date?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_packages_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_reminder_preferences: {
        Row: {
          minutes_before: number[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          minutes_before?: number[]
          updated_at?: string
          user_id: string
        }
        Update: {
          minutes_before?: number[]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_reminder_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_reports: {
        Row: {
          achievements: string | null
          activities_completed: string
          comments: string | null
          created_at: string
          id: string
          lesson_id: string
          performance: string | null
          published_at: string | null
          skills_learned: string[]
          topics_covered: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          achievements?: string | null
          activities_completed?: string
          comments?: string | null
          created_at?: string
          id?: string
          lesson_id: string
          performance?: string | null
          published_at?: string | null
          skills_learned?: string[]
          topics_covered?: string[]
          updated_at?: string
        }
        Update: {
          achievements?: string | null
          activities_completed?: string
          comments?: string | null
          created_at?: string
          id?: string
          lesson_id?: string
          performance?: string | null
          published_at?: string | null
          skills_learned?: string[]
          topics_covered?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_reports_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: true
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          cancellation_reason: string | null
          changed_by_role: Database["public"]["Enums"]["app_role"] | null
          consume_package: boolean
          course_id: string
          created_at: string
          created_by: string | null
          id: string
          last_modified_by: string | null
          meeting_link: string | null
          notes: string | null
          occurrence_on: string | null
          original_end_at: string
          original_start_at: string
          package_id: string | null
          recurrence_slot_id: string | null
          recurring_schedule_id: string | null
          rescheduled_from_lesson_id: string | null
          rescheduled_to_lesson_id: string | null
          rescheduling_note: string | null
          scheduled_end_at: string
          scheduled_start_at: string
          status: string
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancellation_reason?: string | null
          changed_by_role?: Database["public"]["Enums"]["app_role"] | null
          consume_package?: boolean
          course_id: string
          created_at?: string
          created_by?: string | null
          id?: string
          last_modified_by?: string | null
          meeting_link?: string | null
          notes?: string | null
          occurrence_on?: string | null
          original_end_at: string
          original_start_at: string
          package_id?: string | null
          recurrence_slot_id?: string | null
          recurring_schedule_id?: string | null
          rescheduled_from_lesson_id?: string | null
          rescheduled_to_lesson_id?: string | null
          rescheduling_note?: string | null
          scheduled_end_at: string
          scheduled_start_at: string
          status?: string
          student_id: string
          updated_at?: string
        }
        Update: {
          cancellation_reason?: string | null
          changed_by_role?: Database["public"]["Enums"]["app_role"] | null
          consume_package?: boolean
          course_id?: string
          created_at?: string
          created_by?: string | null
          id?: string
          last_modified_by?: string | null
          meeting_link?: string | null
          notes?: string | null
          occurrence_on?: string | null
          original_end_at?: string
          original_start_at?: string
          package_id?: string | null
          recurrence_slot_id?: string | null
          recurring_schedule_id?: string | null
          rescheduled_from_lesson_id?: string | null
          rescheduled_to_lesson_id?: string | null
          rescheduling_note?: string | null
          scheduled_end_at?: string
          scheduled_start_at?: string
          status?: string
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lessons_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_package_fk"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "lesson_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_recurrence_slot_id_fkey"
            columns: ["recurrence_slot_id"]
            isOneToOne: false
            referencedRelation: "recurring_schedule_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_recurring_schedule_id_fkey"
            columns: ["recurring_schedule_id"]
            isOneToOne: false
            referencedRelation: "recurring_schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_rescheduled_from_lesson_id_fkey"
            columns: ["rescheduled_from_lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_rescheduled_to_lesson_id_fkey"
            columns: ["rescheduled_to_lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          body: string
          conversation_id: string
          created_at: string
          id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          conversation_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          body?: string
          conversation_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          conversation_id: string | null
          created_at: string
          event_key: string | null
          id: string
          lesson_id: string | null
          message: string
          read_at: string | null
          source_message_id: string | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conversation_id?: string | null
          created_at?: string
          event_key?: string | null
          id?: string
          lesson_id?: string | null
          message: string
          read_at?: string | null
          source_message_id?: string | null
          title: string
          type?: string
          user_id: string
        }
        Update: {
          conversation_id?: string | null
          created_at?: string
          event_key?: string | null
          id?: string
          lesson_id?: string | null
          message?: string
          read_at?: string | null
          source_message_id?: string | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_source_message_id_fkey"
            columns: ["source_message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      package_transactions: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          explanation: string
          id: string
          lesson_id: string | null
          package_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          explanation: string
          id?: string
          lesson_id?: string | null
          package_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          explanation?: string
          id?: string
          lesson_id?: string | null
          package_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "package_transactions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "package_transactions_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "lesson_packages"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_progress_reports: {
        Row: {
          areas_for_improvement: string | null
          comments: string | null
          conducted_lessons: number
          course_ids: string[]
          created_at: string
          cycle_number: number
          id: string
          next_objectives: string | null
          period_end: string | null
          period_start: string | null
          projects_completed: string[]
          published_at: string | null
          recommendations: string | null
          sent_at: string | null
          skills_acquired: string[]
          status: string
          strengths: string | null
          student_id: string
          topics_covered: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          areas_for_improvement?: string | null
          comments?: string | null
          conducted_lessons?: number
          course_ids?: string[]
          created_at?: string
          cycle_number: number
          id?: string
          next_objectives?: string | null
          period_end?: string | null
          period_start?: string | null
          projects_completed?: string[]
          published_at?: string | null
          recommendations?: string | null
          sent_at?: string | null
          skills_acquired?: string[]
          status?: string
          strengths?: string | null
          student_id: string
          topics_covered?: string[]
          updated_at?: string
        }
        Update: {
          areas_for_improvement?: string | null
          comments?: string | null
          conducted_lessons?: number
          course_ids?: string[]
          created_at?: string
          cycle_number?: number
          id?: string
          next_objectives?: string | null
          period_end?: string | null
          period_start?: string | null
          projects_completed?: string[]
          published_at?: string | null
          recommendations?: string | null
          sent_at?: string | null
          skills_acquired?: string[]
          status?: string
          strengths?: string | null
          student_id?: string
          topics_covered?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_progress_reports_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      parent_student_relationships: {
        Row: {
          created_at: string
          parent_id: string
          relationship: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          parent_id: string
          relationship?: string
          student_id: string
        }
        Update: {
          created_at?: string
          parent_id?: string
          relationship?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "parent_student_relationships_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "parents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "parent_student_relationships_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      parents: {
        Row: {
          active: boolean
          created_at: string
          email: string | null
          full_name: string
          id: string
          phone: string | null
          preferred_language: string
          profile_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          phone?: string | null
          preferred_language?: string
          profile_id?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          phone?: string | null
          preferred_language?: string
          profile_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "parents_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          currency: string
          id: string
          notes: string | null
          package_id: string | null
          payment_date: string
          payment_method: string
          status: string
          student_id: string
          transaction_reference: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          id?: string
          notes?: string | null
          package_id?: string | null
          payment_date?: string
          payment_method?: string
          status?: string
          student_id: string
          transaction_reference?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          id?: string
          notes?: string | null
          package_id?: string | null
          payment_date?: string
          payment_method?: string
          status?: string
          student_id?: string
          transaction_reference?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "lesson_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string
          id: string
          preferred_language: string
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string
          id: string
          preferred_language?: string
          timezone?: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string
          id?: string
          preferred_language?: string
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      recurring_schedule_slots: {
        Row: {
          anchor_on: string | null
          course_id: string
          created_at: string
          duration_minutes: number
          id: string
          interval_weeks: number | null
          logical_key: string
          meeting_link: string | null
          schedule_id: string
          start_time: string
          timezone: string | null
          valid_from: string | null
          valid_until: string | null
          weekday: number
        }
        ComputedFields: never
        Insert: {
          anchor_on?: string | null
          course_id: string
          created_at?: string
          duration_minutes: number
          id?: string
          interval_weeks?: number | null
          logical_key?: string
          meeting_link?: string | null
          schedule_id: string
          start_time: string
          timezone?: string | null
          valid_from?: string | null
          valid_until?: string | null
          weekday: number
        }
        Update: {
          anchor_on?: string | null
          course_id?: string
          created_at?: string
          duration_minutes?: number
          id?: string
          interval_weeks?: number | null
          logical_key?: string
          meeting_link?: string | null
          schedule_id?: string
          start_time?: string
          timezone?: string | null
          valid_from?: string | null
          valid_until?: string | null
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "recurring_schedule_slots_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recurring_schedule_slots_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "recurring_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      recurring_schedules: {
        Row: {
          created_at: string
          created_by: string | null
          ends_on: string | null
          generation_error: string | null
          id: string
          interval_weeks: number
          notes: string | null
          paused_at: string | null
          starts_on: string
          stopped_at: string | null
          student_id: string
          timezone: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_on?: string | null
          generation_error?: string | null
          id?: string
          interval_weeks?: number
          notes?: string | null
          paused_at?: string | null
          starts_on: string
          stopped_at?: string | null
          student_id: string
          timezone: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_on?: string | null
          generation_error?: string | null
          id?: string
          interval_weeks?: number
          notes?: string | null
          paused_at?: string | null
          starts_on?: string
          stopped_at?: string | null
          student_id?: string
          timezone?: string
        }
        Relationships: [
          {
            foreignKeyName: "recurring_schedules_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_enrollments: {
        Row: {
          active: boolean
          course_id: string
          created_at: string
          id: string
          progress_percent: number
          started_at: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          course_id: string
          created_at?: string
          id?: string
          progress_percent?: number
          started_at?: string
          student_id: string
        }
        Update: {
          active?: boolean
          course_id?: string
          created_at?: string
          id?: string
          progress_percent?: number
          started_at?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_enrollments_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_progress: {
        Row: {
          completed_topic_ids: string[]
          current_topic_id: string | null
          custom_objectives: string[]
          enrollment_id: string
          id: string
          observations: string | null
          projects_completed: string[]
          published: boolean
          skills_acquired: string[]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_topic_ids?: string[]
          current_topic_id?: string | null
          custom_objectives?: string[]
          enrollment_id: string
          id?: string
          observations?: string | null
          projects_completed?: string[]
          published?: boolean
          skills_acquired?: string[]
          updated_at?: string
        }
        Update: {
          completed_topic_ids?: string[]
          current_topic_id?: string | null
          custom_objectives?: string[]
          enrollment_id?: string
          id?: string
          observations?: string | null
          projects_completed?: string[]
          published?: boolean
          skills_acquired?: string[]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_progress_current_topic_id_fkey"
            columns: ["current_topic_id"]
            isOneToOne: false
            referencedRelation: "course_topics"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_progress_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: true
            referencedRelation: "student_enrollments"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          active: boolean
          avatar_url: string | null
          created_at: string
          date_of_birth: string | null
          email: string | null
          enrollment_date: string
          full_name: string
          id: string
          internal_notes: string | null
          phone: string | null
          preferred_language: string
          profile_id: string | null
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          avatar_url?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          enrollment_date?: string
          full_name: string
          id?: string
          internal_notes?: string | null
          phone?: string | null
          preferred_language?: string
          profile_id?: string | null
          timezone?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          avatar_url?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          enrollment_date?: string
          full_name?: string
          id?: string
          internal_notes?: string | null
          phone?: string | null
          preferred_language?: string
          profile_id?: string | null
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "students_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_availability_exceptions: {
        Row: {
          created_at: string
          exception_date: string
          intervals: Json | null
          is_day_off: boolean
          note: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          exception_date: string
          intervals?: Json | null
          is_day_off?: boolean
          note?: string | null
        }
        Update: {
          created_at?: string
          exception_date?: string
          intervals?: Json | null
          is_day_off?: boolean
          note?: string | null
        }
        Relationships: []
      }
      teacher_blocked_periods: {
        Row: {
          created_at: string
          end_at: string
          id: string
          reason: string
          start_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_at: string
          id?: string
          reason?: string
          start_at: string
        }
        Update: {
          created_at?: string
          end_at?: string
          id?: string
          reason?: string
          start_at?: string
        }
        Relationships: []
      }
      teacher_working_hours: {
        Row: {
          intervals: NonNullable<Json>
          timezone: string
          updated_at: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          intervals?: NonNullable<Json>
          timezone?: string
          updated_at?: string
          weekday: number
        }
        Update: {
          intervals?: NonNullable<Json>
          timezone?: string
          updated_at?: string
          weekday?: number
        }
        Relationships: []
      }
      telegram_accounts: {
        Row: {
          chat_id: string
          created_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          created_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          chat_id?: string
          created_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "telegram_accounts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_deliveries: {
        Row: {
          attempts: number
          claimed_at: string | null
          created_at: string
          id: string
          last_error: string | null
          notification_id: string
          sent_at: string | null
          telegram_message_id: number | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          notification_id: string
          sent_at?: string | null
          telegram_message_id?: number | null
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          id?: string
          last_error?: string | null
          notification_id?: string
          sent_at?: string | null
          telegram_message_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "telegram_deliveries_notification_id_fkey"
            columns: ["notification_id"]
            isOneToOne: true
            referencedRelation: "notifications"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_dispatcher_config: {
        Row: {
          dispatch_token: string
          enabled: boolean
          endpoint_url: string
          id: boolean
        }
        ComputedFields: never
        Insert: {
          dispatch_token?: string
          enabled?: boolean
          endpoint_url: string
          id?: boolean
        }
        Update: {
          dispatch_token?: string
          enabled?: boolean
          endpoint_url?: string
          id?: boolean
        }
        Relationships: []
      }
      telegram_updates: {
        Row: {
          chat_id: string
          created_at: string
          message_id: string | null
          update_id: number
        }
        ComputedFields: never
        Insert: {
          chat_id: string
          created_at?: string
          message_id?: string | null
          update_id: number
        }
        Update: {
          chat_id?: string
          created_at?: string
          message_id?: string | null
          update_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "telegram_updates_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "messages"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_family_invitation_secure: {
        Args: { _token_hash: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      activate_telegram_dispatcher_secure: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      can_access_conversation: {
        Args: { _conversation_id: string }
        Returns: boolean
      }
      cancel_lesson_secure: {
        Args: { _lesson_id: string; _note?: string }
        Returns: string
      }
      complete_lesson_secure: {
        Args: {
          _achievements: string
          _activities: string
          _attendance: string
          _attendance_explanation: string
          _comments: string
          _lesson_id: string
          _package_id: string
          _performance: string
          _progress_percent: number
          _publish: boolean
          _skills: string[]
          _topics: string[]
        }
        Returns: string
      }
      control_recurring_schedule_secure: {
        Args: { _action: string; _id: string }
        Returns: undefined
      }
      create_family_invitation_secure: {
        Args: {
          _email: string
          _parent_id?: string
          _role: Database["public"]["Enums"]["app_role"]
          _student_id?: string
          _token_hash: string
        }
        Returns: string
      }
      dispatch_lesson_reminders: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      ensure_messaging_conversations_secure: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      expand_recurring_schedules: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      get_available_lesson_slots: {
        Args: { _days?: number; _lesson_id: string }
        Returns: {
          end_at: string
          start_at: string
        }[]
      }
      get_conversation_messages_page_secure: {
        Args: { _before?: string; _conversation_id: string }
        Returns: {
          body: string
          created_at: string
          message_id: string
          sender_id: string
          sender_name: string
        }[]
      }
      get_family_invitation_secure: {
        Args: { _token_hash: string }
        Returns: Json
      }
      is_parent_of_student: { Args: { _student_id: string }; Returns: boolean }
      is_student_self: { Args: { _student_id: string }; Returns: boolean }
      is_teacher: { Args: Record<PropertyKey, never>; Returns: boolean }
      list_conversation_messages_secure: {
        Args: { _conversation_id: string }
        Returns: {
          body: string
          created_at: string
          message_id: string
          sender_id: string
          sender_name: string
        }[]
      }
      list_conversations_secure: {
        Args: Record<PropertyKey, never>
        Returns: {
          conversation_id: string
          kind: string
          last_message: string
          last_message_at: string
          parent_id: string
          parent_name: string
          student_id: string
          student_name: string
          unread_count: number
        }[]
      }
      mark_conversation_message_read_secure: {
        Args: { _conversation_id: string; _message_id: string }
        Returns: undefined
      }
      mark_conversation_read_secure: {
        Args: { _conversation_id: string }
        Returns: undefined
      }
      materialize_recurring_schedule: {
        Args: { _id: string; _strict?: boolean }
        Returns: number
      }
      post_conversation_message: {
        Args: {
          _body: string
          _conversation_id: string
          _message_id: string
          _sender_id: string
        }
        Returns: string
      }
      record_payment_secure: {
        Args: {
          _amount: number
          _currency: string
          _expiration?: string
          _lessons?: number
          _method: string
          _notes: string
          _package_id?: string
          _package_name?: string
          _payment_date: string
          _record_id: string
          _reference: string
          _status: string
          _student_id: string
        }
        Returns: string
      }
      reply_to_telegram_message_secure: {
        Args: {
          _body: string
          _chat_id: string
          _reply_to_message_id: number
          _update_id: number
        }
        Returns: string
      }
      request_telegram_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      reschedule_lesson_secure: {
        Args: { _lesson_id: string; _new_start_at: string; _note?: string }
        Returns: string
      }
      review_homework_secure: {
        Args: { _complete: boolean; _feedback: string; _homework_id: string }
        Returns: string
      }
      save_family_secure: {
        Args: {
          _child_ids: string[]
          _email: string
          _full_name: string
          _parent_id?: string
          _phone: string
        }
        Returns: string
      }
      save_family_with_id_secure: {
        Args: {
          _child_ids: string[]
          _email: string
          _full_name: string
          _parent_id: string
          _phone: string
        }
        Returns: string
      }
      save_progress_report_secure: {
        Args: {
          _content: Json
          _cycle: number
          _publish: boolean
          _student_id: string
        }
        Returns: string
      }
      save_recurring_schedule_input: { Args: { _input: Json }; Returns: string }
      save_recurring_schedule_secure: {
        Args: {
          _effective_on: string
          _ends_on: string
          _id: string
          _interval_weeks: number
          _notes?: string
          _slots: Json
          _starts_on: string
          _student_id: string
          _timezone: string
        }
        Returns: string
      }
      send_conversation_message_secure: {
        Args: { _body: string; _conversation_id: string; _message_id: string }
        Returns: string
      }
      set_telegram_chat_id_secure: {
        Args: { _chat_id: string }
        Returns: undefined
      }
      submit_homework_secure: {
        Args: {
          _comments: string
          _homework_id: string
          _links: string[]
          _submission_id: string
        }
        Returns: string
      }
    }
    Enums: {
      app_role: "admin" | "student" | "parent"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "student", "parent"],
    },
  },
} as const
