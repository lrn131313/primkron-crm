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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      activity_log: {
        Row: {
          action_type: string
          car_id: string | null
          created_at: string | null
          customer_id: string | null
          dealership_id: string | null
          description: string | null
          entity_id: string | null
          entity_type: string | null
          id: string
          metadata: Json | null
          sale_id: string | null
          user_id: string | null
          user_name: string | null
        }
        Insert: {
          action_type: string
          car_id?: string | null
          created_at?: string | null
          customer_id?: string | null
          dealership_id?: string | null
          description?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: Json | null
          sale_id?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Update: {
          action_type?: string
          car_id?: string | null
          created_at?: string | null
          customer_id?: string | null
          dealership_id?: string | null
          description?: string | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
          metadata?: Json | null
          sale_id?: string | null
          user_id?: string | null
          user_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_log_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "cars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_log_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["car_id"]
          },
          {
            foreignKeyName: "activity_log_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_log_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_log_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_log_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_log_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_log_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["vanzare_id"]
          },
          {
            foreignKeyName: "activity_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_log_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
        ]
      }
      admin_audit_log: {
        Row: {
          action: string
          admin_id: string | null
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_name: string | null
          entity_type: string
          id: string
        }
        Insert: {
          action: string
          admin_id?: string | null
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_name?: string | null
          entity_type: string
          id?: string
        }
        Update: {
          action?: string
          admin_id?: string | null
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_name?: string | null
          entity_type?: string
          id?: string
        }
        Relationships: []
      }
      admin_search_log: {
        Row: {
          categories: Json | null
          created_at: string
          id: string
          query: string
          result_count: number
          user_id: string
        }
        Insert: {
          categories?: Json | null
          created_at?: string
          id?: string
          query: string
          result_count: number
          user_id: string
        }
        Update: {
          categories?: Json | null
          created_at?: string
          id?: string
          query?: string
          result_count?: number
          user_id?: string
        }
        Relationships: []
      }
      agent_achievements: {
        Row: {
          achievement_code: string
          agent_id: string
          dealership_id: string
          id: string
          metadata: Json | null
          unlocked_at: string
        }
        Insert: {
          achievement_code: string
          agent_id: string
          dealership_id: string
          id?: string
          metadata?: Json | null
          unlocked_at?: string
        }
        Update: {
          achievement_code?: string
          agent_id?: string
          dealership_id?: string
          id?: string
          metadata?: Json | null
          unlocked_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_achievements_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_achievements_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "agent_achievements_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_achievements_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_achievements_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_streaks: {
        Row: {
          agent_id: string
          current_streak: number
          dealership_id: string
          id: string
          last_activity_date: string | null
          longest_streak: number
          updated_at: string
        }
        Insert: {
          agent_id: string
          current_streak?: number
          dealership_id: string
          id?: string
          last_activity_date?: string | null
          longest_streak?: number
          updated_at?: string
        }
        Update: {
          agent_id?: string
          current_streak?: number
          dealership_id?: string
          id?: string
          last_activity_date?: string | null
          longest_streak?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_streaks_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_streaks_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: true
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "agent_streaks_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_streaks_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_streaks_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_targets: {
        Row: {
          agent_id: string | null
          created_at: string
          dealership_id: string
          id: string
          metric: string
          period_end: string
          period_start: string
          target_value: number
          updated_at: string
        }
        Insert: {
          agent_id?: string | null
          created_at?: string
          dealership_id: string
          id?: string
          metric: string
          period_end: string
          period_start: string
          target_value: number
          updated_at?: string
        }
        Update: {
          agent_id?: string | null
          created_at?: string
          dealership_id?: string
          id?: string
          metric?: string
          period_end?: string
          period_start?: string
          target_value?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "agent_targets_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_targets_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "agent_targets_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_targets_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agent_targets_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      arhive_dealeri: {
        Row: {
          ciclu_din: string
          creata_la: string
          cui: string | null
          dealership_id: string
          denumire: string | null
          gata_la: string | null
          id: string
          marime: number
          motiv_esec: string | null
          numar_fisiere: number
          numar_mese: number
          owner_email: string | null
          owner_user_id: string | null
          parti: Json
          stare: string
        }
        Insert: {
          ciclu_din: string
          creata_la?: string
          cui?: string | null
          dealership_id: string
          denumire?: string | null
          gata_la?: string | null
          id?: string
          marime?: number
          motiv_esec?: string | null
          numar_fisiere?: number
          numar_mese?: number
          owner_email?: string | null
          owner_user_id?: string | null
          parti?: Json
          stare?: string
        }
        Update: {
          ciclu_din?: string
          creata_la?: string
          cui?: string | null
          dealership_id?: string
          denumire?: string | null
          gata_la?: string | null
          id?: string
          marime?: number
          motiv_esec?: string | null
          numar_fisiere?: number
          numar_mese?: number
          owner_email?: string | null
          owner_user_id?: string | null
          parti?: Json
          stare?: string
        }
        Relationships: []
      }
      car_documents: {
        Row: {
          car_id: string
          created_at: string
          crm_document_type: string | null
          dealership_id: string
          deleted_at: string | null
          description: string | null
          file_name: string
          file_size: number | null
          file_type: string | null
          file_url: string | null
          id: string
          storage_path: string | null
          uploaded_by: string | null
        }
        Insert: {
          car_id: string
          created_at?: string
          crm_document_type?: string | null
          dealership_id: string
          deleted_at?: string | null
          description?: string | null
          file_name: string
          file_size?: number | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          storage_path?: string | null
          uploaded_by?: string | null
        }
        Update: {
          car_id?: string
          created_at?: string
          crm_document_type?: string | null
          dealership_id?: string
          deleted_at?: string | null
          description?: string | null
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          storage_path?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "car_documents_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "cars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_documents_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["car_id"]
          },
          {
            foreignKeyName: "car_documents_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_documents_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_documents_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      car_images: {
        Row: {
          car_id: string
          created_at: string | null
          dealership_id: string
          display_order: number | null
          id: string
          image_url: string
          is_primary: boolean | null
        }
        Insert: {
          car_id: string
          created_at?: string | null
          dealership_id: string
          display_order?: number | null
          id?: string
          image_url: string
          is_primary?: boolean | null
        }
        Update: {
          car_id?: string
          created_at?: string | null
          dealership_id?: string
          display_order?: number | null
          id?: string
          image_url?: string
          is_primary?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "car_images_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "cars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_images_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["car_id"]
          },
          {
            foreignKeyName: "car_images_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_images_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_images_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      car_notes: {
        Row: {
          car_id: string
          content: string
          created_at: string | null
          created_by: string | null
          dealership_id: string
          id: string
          updated_at: string | null
        }
        Insert: {
          car_id: string
          content: string
          created_at?: string | null
          created_by?: string | null
          dealership_id: string
          id?: string
          updated_at?: string | null
        }
        Update: {
          car_id?: string
          content?: string
          created_at?: string | null
          created_by?: string | null
          dealership_id?: string
          id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "car_notes_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "cars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_notes_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["car_id"]
          },
          {
            foreignKeyName: "car_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "car_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      car_price_history: {
        Row: {
          car_id: string
          changed_at: string
          changed_by: string | null
          created_at: string
          dealership_id: string
          id: string
          new_price: number | null
          old_price: number | null
          price_field: string
        }
        Insert: {
          car_id: string
          changed_at?: string
          changed_by?: string | null
          created_at?: string
          dealership_id: string
          id?: string
          new_price?: number | null
          old_price?: number | null
          price_field?: string
        }
        Update: {
          car_id?: string
          changed_at?: string
          changed_by?: string | null
          created_at?: string
          dealership_id?: string
          id?: string
          new_price?: number | null
          old_price?: number | null
          price_field?: string
        }
        Relationships: [
          {
            foreignKeyName: "car_price_history_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "cars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_price_history_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["car_id"]
          },
          {
            foreignKeyName: "car_price_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_price_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "car_price_history_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_price_history_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_price_history_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      car_reservations: {
        Row: {
          car_id: string
          created_at: string
          customer_id: string | null
          deposit_amount: number | null
          expires_at: string | null
          id: string
          notes: string | null
          release_reason: string | null
          released_at: string | null
          reservation_type: string
          reserved_at: string
          reserved_by: string | null
        }
        Insert: {
          car_id: string
          created_at?: string
          customer_id?: string | null
          deposit_amount?: number | null
          expires_at?: string | null
          id?: string
          notes?: string | null
          release_reason?: string | null
          released_at?: string | null
          reservation_type?: string
          reserved_at?: string
          reserved_by?: string | null
        }
        Update: {
          car_id?: string
          created_at?: string
          customer_id?: string | null
          deposit_amount?: number | null
          expires_at?: string | null
          id?: string
          notes?: string | null
          release_reason?: string | null
          released_at?: string | null
          reservation_type?: string
          reserved_at?: string
          reserved_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "car_reservations_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "cars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_reservations_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["car_id"]
          },
          {
            foreignKeyName: "car_reservations_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_reservations_reserved_by_profiles_fkey"
            columns: ["reserved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_reservations_reserved_by_profiles_fkey"
            columns: ["reserved_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
        ]
      }
      car_shares: {
        Row: {
          car_id: string
          created_at: string
          created_by: string | null
          dealership_id: string
          expires_at: string | null
          id: string
          token: string
          views_count: number
        }
        Insert: {
          car_id: string
          created_at?: string
          created_by?: string | null
          dealership_id: string
          expires_at?: string | null
          id?: string
          token?: string
          views_count?: number
        }
        Update: {
          car_id?: string
          created_at?: string
          created_by?: string | null
          dealership_id?: string
          expires_at?: string | null
          id?: string
          token?: string
          views_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "car_shares_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "cars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_shares_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["car_id"]
          },
          {
            foreignKeyName: "car_shares_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_shares_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "car_shares_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      cars: {
        Row: {
          accident_details: string | null
          added_by: string | null
          battery: string | null
          body_type: string | null
          certificat_autenticitate_numar: string | null
          certificat_autenticitate_seria: string | null
          civ_series: string | null
          co2_emissions: number | null
          color_exterior: string | null
          color_interior: string | null
          color_type: string | null
          cost_ad_platform: number | null
          cost_buyer_commission: number | null
          cost_detailing: number | null
          cost_maintenance: number | null
          cost_other: number | null
          cost_other_2: number | null
          cost_other_2_label: string | null
          cost_other_3: number | null
          cost_other_3_label: string | null
          cost_other_label: string | null
          cost_rar: number | null
          cost_rca: number | null
          cost_reconditioning: number | null
          cost_sale_commission: number | null
          cost_temp_plates: number | null
          cost_tires: number | null
          cost_transport: number | null
          cost_tv: number | null
          cost_warranty: number | null
          country_of_origin: string | null
          created_at: string | null
          dealership_id: string
          deleted_at: string | null
          delivery_conditions: string | null
          documents: string[] | null
          doors: number | null
          drivetrain: string | null
          emission_standard: string | null
          engine: string | null
          engine_capacity_cc: number | null
          engine_serial: string | null
          fabrication_date: string | null
          featured: boolean | null
          featured_until: string | null
          features: string[] | null
          financing_available: boolean | null
          first_owner: boolean | null
          first_registration_date: string | null
          flood_damaged: boolean | null
          frame_damage: boolean | null
          fuel_economy: string | null
          fuel_type: string | null
          generation: string | null
          horsepower: number | null
          id: string
          inspection_date: string | null
          inspection_notes: string | null
          inspection_passed: boolean | null
          invoice_date: string | null
          invoice_number: string | null
          itp_certificate_number: string | null
          itp_expiry_date: string | null
          leasing_takeover: boolean | null
          list_price: number | null
          location_spot: string | null
          make: string
          make_search: string | null
          market_value_estimated: number | null
          masa_maxima_kg: number | null
          mileage: number | null
          model: string
          model_search: string | null
          msrp: number | null
          nc8_code: string | null
          negotiable: boolean | null
          net_weight_kg: number | null
          no_accident: boolean | null
          notes: string | null
          num_keys: number | null
          price_ron: number | null
          primary_image_url: string | null
          purchaser: string | null
          rca_expiry_date: string | null
          rca_insurer: string | null
          rca_policy_number: string | null
          registered_in_romania: boolean | null
          registration_number: string | null
          right_hand_drive: boolean | null
          search_vector: unknown
          seats: number | null
          service_book: boolean | null
          sold_at: string | null
          sold_to: string | null
          status: string | null
          stock_number: string
          supplier: string | null
          total_cost: number | null
          transaction_nature: string | null
          transmission: string | null
          transport_mode: string | null
          trim: string | null
          tuning: boolean | null
          tva_la_marja: boolean | null
          updated_at: string | null
          vat_deductible: boolean | null
          vehicle_condition: string
          vin: string
          vintage_car: boolean | null
          warranty_date: string | null
          warranty_km: number | null
          year: number
        }
        Insert: {
          accident_details?: string | null
          added_by?: string | null
          battery?: string | null
          body_type?: string | null
          certificat_autenticitate_numar?: string | null
          certificat_autenticitate_seria?: string | null
          civ_series?: string | null
          co2_emissions?: number | null
          color_exterior?: string | null
          color_interior?: string | null
          color_type?: string | null
          cost_ad_platform?: number | null
          cost_buyer_commission?: number | null
          cost_detailing?: number | null
          cost_maintenance?: number | null
          cost_other?: number | null
          cost_other_2?: number | null
          cost_other_2_label?: string | null
          cost_other_3?: number | null
          cost_other_3_label?: string | null
          cost_other_label?: string | null
          cost_rar?: number | null
          cost_rca?: number | null
          cost_reconditioning?: number | null
          cost_sale_commission?: number | null
          cost_temp_plates?: number | null
          cost_tires?: number | null
          cost_transport?: number | null
          cost_tv?: number | null
          cost_warranty?: number | null
          country_of_origin?: string | null
          created_at?: string | null
          dealership_id: string
          deleted_at?: string | null
          delivery_conditions?: string | null
          documents?: string[] | null
          doors?: number | null
          drivetrain?: string | null
          emission_standard?: string | null
          engine?: string | null
          engine_capacity_cc?: number | null
          engine_serial?: string | null
          fabrication_date?: string | null
          featured?: boolean | null
          featured_until?: string | null
          features?: string[] | null
          financing_available?: boolean | null
          first_owner?: boolean | null
          first_registration_date?: string | null
          flood_damaged?: boolean | null
          frame_damage?: boolean | null
          fuel_economy?: string | null
          fuel_type?: string | null
          generation?: string | null
          horsepower?: number | null
          id?: string
          inspection_date?: string | null
          inspection_notes?: string | null
          inspection_passed?: boolean | null
          invoice_date?: string | null
          invoice_number?: string | null
          itp_certificate_number?: string | null
          itp_expiry_date?: string | null
          leasing_takeover?: boolean | null
          list_price?: number | null
          location_spot?: string | null
          make: string
          make_search?: string | null
          market_value_estimated?: number | null
          masa_maxima_kg?: number | null
          mileage?: number | null
          model: string
          model_search?: string | null
          msrp?: number | null
          nc8_code?: string | null
          negotiable?: boolean | null
          net_weight_kg?: number | null
          no_accident?: boolean | null
          notes?: string | null
          num_keys?: number | null
          price_ron?: number | null
          primary_image_url?: string | null
          purchaser?: string | null
          rca_expiry_date?: string | null
          rca_insurer?: string | null
          rca_policy_number?: string | null
          registered_in_romania?: boolean | null
          registration_number?: string | null
          right_hand_drive?: boolean | null
          search_vector?: unknown
          seats?: number | null
          service_book?: boolean | null
          sold_at?: string | null
          sold_to?: string | null
          status?: string | null
          stock_number: string
          supplier?: string | null
          total_cost?: number | null
          transaction_nature?: string | null
          transmission?: string | null
          transport_mode?: string | null
          trim?: string | null
          tuning?: boolean | null
          tva_la_marja?: boolean | null
          updated_at?: string | null
          vat_deductible?: boolean | null
          vehicle_condition: string
          vin: string
          vintage_car?: boolean | null
          warranty_date?: string | null
          warranty_km?: number | null
          year: number
        }
        Update: {
          accident_details?: string | null
          added_by?: string | null
          battery?: string | null
          body_type?: string | null
          certificat_autenticitate_numar?: string | null
          certificat_autenticitate_seria?: string | null
          civ_series?: string | null
          co2_emissions?: number | null
          color_exterior?: string | null
          color_interior?: string | null
          color_type?: string | null
          cost_ad_platform?: number | null
          cost_buyer_commission?: number | null
          cost_detailing?: number | null
          cost_maintenance?: number | null
          cost_other?: number | null
          cost_other_2?: number | null
          cost_other_2_label?: string | null
          cost_other_3?: number | null
          cost_other_3_label?: string | null
          cost_other_label?: string | null
          cost_rar?: number | null
          cost_rca?: number | null
          cost_reconditioning?: number | null
          cost_sale_commission?: number | null
          cost_temp_plates?: number | null
          cost_tires?: number | null
          cost_transport?: number | null
          cost_tv?: number | null
          cost_warranty?: number | null
          country_of_origin?: string | null
          created_at?: string | null
          dealership_id?: string
          deleted_at?: string | null
          delivery_conditions?: string | null
          documents?: string[] | null
          doors?: number | null
          drivetrain?: string | null
          emission_standard?: string | null
          engine?: string | null
          engine_capacity_cc?: number | null
          engine_serial?: string | null
          fabrication_date?: string | null
          featured?: boolean | null
          featured_until?: string | null
          features?: string[] | null
          financing_available?: boolean | null
          first_owner?: boolean | null
          first_registration_date?: string | null
          flood_damaged?: boolean | null
          frame_damage?: boolean | null
          fuel_economy?: string | null
          fuel_type?: string | null
          generation?: string | null
          horsepower?: number | null
          id?: string
          inspection_date?: string | null
          inspection_notes?: string | null
          inspection_passed?: boolean | null
          invoice_date?: string | null
          invoice_number?: string | null
          itp_certificate_number?: string | null
          itp_expiry_date?: string | null
          leasing_takeover?: boolean | null
          list_price?: number | null
          location_spot?: string | null
          make?: string
          make_search?: string | null
          market_value_estimated?: number | null
          masa_maxima_kg?: number | null
          mileage?: number | null
          model?: string
          model_search?: string | null
          msrp?: number | null
          nc8_code?: string | null
          negotiable?: boolean | null
          net_weight_kg?: number | null
          no_accident?: boolean | null
          notes?: string | null
          num_keys?: number | null
          price_ron?: number | null
          primary_image_url?: string | null
          purchaser?: string | null
          rca_expiry_date?: string | null
          rca_insurer?: string | null
          rca_policy_number?: string | null
          registered_in_romania?: boolean | null
          registration_number?: string | null
          right_hand_drive?: boolean | null
          search_vector?: unknown
          seats?: number | null
          service_book?: boolean | null
          sold_at?: string | null
          sold_to?: string | null
          status?: string | null
          stock_number?: string
          supplier?: string | null
          total_cost?: number | null
          transaction_nature?: string | null
          transmission?: string | null
          transport_mode?: string | null
          trim?: string | null
          tuning?: boolean | null
          tva_la_marja?: boolean | null
          updated_at?: string | null
          vat_deductible?: boolean | null
          vehicle_condition?: string
          vin?: string
          vintage_car?: boolean | null
          warranty_date?: string | null
          warranty_km?: number | null
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "cars_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cars_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "cars_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cars_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cars_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cars_sold_to_fkey"
            columns: ["sold_to"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      communication_logs: {
        Row: {
          agent_id: string
          body_preview: string | null
          channel: string
          created_at: string
          customer_id: string
          dealership_id: string
          direction: string
          duration_seconds: number | null
          id: string
          is_manual: boolean
          sale_id: string | null
          started_at: string
          status: string
          subject: string | null
          task_id: string | null
          updated_at: string
        }
        Insert: {
          agent_id: string
          body_preview?: string | null
          channel: string
          created_at?: string
          customer_id: string
          dealership_id: string
          direction: string
          duration_seconds?: number | null
          id?: string
          is_manual?: boolean
          sale_id?: string | null
          started_at?: string
          status?: string
          subject?: string | null
          task_id?: string | null
          updated_at?: string
        }
        Update: {
          agent_id?: string
          body_preview?: string | null
          channel?: string
          created_at?: string
          customer_id?: string
          dealership_id?: string
          direction?: string
          duration_seconds?: number | null
          id?: string
          is_manual?: boolean
          sale_id?: string | null
          started_at?: string
          status?: string
          subject?: string | null
          task_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "communication_logs_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communication_logs_agent_id_fkey"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "communication_logs_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communication_logs_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communication_logs_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communication_logs_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communication_logs_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "communication_logs_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["vanzare_id"]
          },
          {
            foreignKeyName: "communication_logs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      comparison_shares: {
        Row: {
          car_ids: string[]
          created_at: string
          created_by: string | null
          dealership_id: string
          expires_at: string | null
          id: string
          label: string | null
          token: string
          views_count: number
        }
        Insert: {
          car_ids: string[]
          created_at?: string
          created_by?: string | null
          dealership_id: string
          expires_at?: string | null
          id?: string
          label?: string | null
          token?: string
          views_count?: number
        }
        Update: {
          car_ids?: string[]
          created_at?: string
          created_by?: string | null
          dealership_id?: string
          expires_at?: string | null
          id?: string
          label?: string | null
          token?: string
          views_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "comparison_shares_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comparison_shares_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comparison_shares_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_attachments: {
        Row: {
          contract_id: string | null
          created_at: string | null
          dealership_id: string
          file_name: string
          file_size: number | null
          file_type: string | null
          id: string
          storage_path: string
          test_drive_id: string | null
          uploaded_by: string | null
        }
        Insert: {
          contract_id?: string | null
          created_at?: string | null
          dealership_id: string
          file_name: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          storage_path: string
          test_drive_id?: string | null
          uploaded_by?: string | null
        }
        Update: {
          contract_id?: string | null
          created_at?: string | null
          dealership_id?: string
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          storage_path?: string
          test_drive_id?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_attachments_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_attachments_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_attachments_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_attachments_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_attachments_test_drive_id_fkey"
            columns: ["test_drive_id"]
            isOneToOne: false
            referencedRelation: "test_drives"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_clauses: {
        Row: {
          body: string
          contract_id: string
          created_at: string
          created_by: string
          dealership_id: string
          id: string
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          body?: string
          contract_id: string
          created_at?: string
          created_by: string
          dealership_id: string
          id?: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          contract_id?: string
          created_at?: string
          created_by?: string
          dealership_id?: string
          id?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contract_clauses_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_clauses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_clauses_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "contract_clauses_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_clauses_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_clauses_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_notes: {
        Row: {
          content: string
          contract_id: string
          created_at: string | null
          created_by: string
          dealership_id: string
          id: string
          updated_at: string | null
        }
        Insert: {
          content: string
          contract_id: string
          created_at?: string | null
          created_by: string
          dealership_id: string
          id?: string
          updated_at?: string | null
        }
        Update: {
          content?: string
          contract_id?: string
          created_at?: string | null
          created_by?: string
          dealership_id?: string
          id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contract_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "document_notes_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      contract_party_snapshots: {
        Row: {
          contract_id: string
          created_at: string | null
          customer_id: string
          dealership_id: string
          id: string
          snapshot_data: Json
        }
        Insert: {
          contract_id: string
          created_at?: string | null
          customer_id: string
          dealership_id: string
          id?: string
          snapshot_data: Json
        }
        Update: {
          contract_id?: string
          created_at?: string | null
          customer_id?: string
          dealership_id?: string
          id?: string
          snapshot_data?: Json
        }
        Relationships: [
          {
            foreignKeyName: "contract_party_snapshots_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_party_snapshots_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_party_snapshots_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_party_snapshots_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contract_party_snapshots_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      contracts: {
        Row: {
          aml_check_status: string | null
          assigned_agent_id: string | null
          body_html: string | null
          body_json: Json | null
          car_id: string | null
          contract_data: Json | null
          contract_number: string
          contract_type: string | null
          cost_at_signing: number | null
          created_at: string | null
          created_by: string | null
          customer_feedback: string | null
          customer_id: string
          dealership_id: string
          deleted_at: string | null
          delivery_date: string | null
          delivery_protocol_signed: boolean | null
          delivery_term_days: number | null
          digital_signature_status: string | null
          discount: number | null
          document_number: string | null
          document_type: string
          docx_url: string | null
          down_payment: number | null
          fx_rate_at_signing: number | null
          id: string
          lei_manual_rate: number | null
          lei_rate_mode: string
          lei_rate_used: number | null
          list_price_at_signing: number | null
          notes: string | null
          offer_benefits: string[] | null
          original_pdf_path: string | null
          parent_contract_id: string | null
          payment_method: string | null
          pdf_url: string | null
          sale_id: string | null
          sale_price: number
          signed_date: string | null
          signed_pdf_path: string | null
          status: string | null
          test_drive_checklist: Json | null
          test_drive_date: string | null
          test_drive_duration: number | null
          test_drive_id: string | null
          test_drive_interested: boolean | null
          test_drive_km_end: number | null
          test_drive_km_start: number | null
          test_drive_route: string | null
          updated_at: string | null
          version: number
        }
        Insert: {
          aml_check_status?: string | null
          assigned_agent_id?: string | null
          body_html?: string | null
          body_json?: Json | null
          car_id?: string | null
          contract_data?: Json | null
          contract_number: string
          contract_type?: string | null
          cost_at_signing?: number | null
          created_at?: string | null
          created_by?: string | null
          customer_feedback?: string | null
          customer_id: string
          dealership_id: string
          deleted_at?: string | null
          delivery_date?: string | null
          delivery_protocol_signed?: boolean | null
          delivery_term_days?: number | null
          digital_signature_status?: string | null
          discount?: number | null
          document_number?: string | null
          document_type?: string
          docx_url?: string | null
          down_payment?: number | null
          fx_rate_at_signing?: number | null
          id?: string
          lei_manual_rate?: number | null
          lei_rate_mode?: string
          lei_rate_used?: number | null
          list_price_at_signing?: number | null
          notes?: string | null
          offer_benefits?: string[] | null
          original_pdf_path?: string | null
          parent_contract_id?: string | null
          payment_method?: string | null
          pdf_url?: string | null
          sale_id?: string | null
          sale_price: number
          signed_date?: string | null
          signed_pdf_path?: string | null
          status?: string | null
          test_drive_checklist?: Json | null
          test_drive_date?: string | null
          test_drive_duration?: number | null
          test_drive_id?: string | null
          test_drive_interested?: boolean | null
          test_drive_km_end?: number | null
          test_drive_km_start?: number | null
          test_drive_route?: string | null
          updated_at?: string | null
          version?: number
        }
        Update: {
          aml_check_status?: string | null
          assigned_agent_id?: string | null
          body_html?: string | null
          body_json?: Json | null
          car_id?: string | null
          contract_data?: Json | null
          contract_number?: string
          contract_type?: string | null
          cost_at_signing?: number | null
          created_at?: string | null
          created_by?: string | null
          customer_feedback?: string | null
          customer_id?: string
          dealership_id?: string
          deleted_at?: string | null
          delivery_date?: string | null
          delivery_protocol_signed?: boolean | null
          delivery_term_days?: number | null
          digital_signature_status?: string | null
          discount?: number | null
          document_number?: string | null
          document_type?: string
          docx_url?: string | null
          down_payment?: number | null
          fx_rate_at_signing?: number | null
          id?: string
          lei_manual_rate?: number | null
          lei_rate_mode?: string
          lei_rate_used?: number | null
          list_price_at_signing?: number | null
          notes?: string | null
          offer_benefits?: string[] | null
          original_pdf_path?: string | null
          parent_contract_id?: string | null
          payment_method?: string | null
          pdf_url?: string | null
          sale_id?: string | null
          sale_price?: number
          signed_date?: string | null
          signed_pdf_path?: string | null
          status?: string | null
          test_drive_checklist?: Json | null
          test_drive_date?: string | null
          test_drive_duration?: number | null
          test_drive_id?: string | null
          test_drive_interested?: boolean | null
          test_drive_km_end?: number | null
          test_drive_km_start?: number | null
          test_drive_route?: string | null
          updated_at?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "contracts_assigned_agent_id_fkey"
            columns: ["assigned_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_assigned_agent_id_fkey"
            columns: ["assigned_agent_id"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "contracts_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "cars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["car_id"]
          },
          {
            foreignKeyName: "contracts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "contracts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_parent_contract_id_fkey"
            columns: ["parent_contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contracts_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["vanzare_id"]
          },
          {
            foreignKeyName: "contracts_test_drive_id_fkey"
            columns: ["test_drive_id"]
            isOneToOne: false
            referencedRelation: "test_drives"
            referencedColumns: ["id"]
          },
        ]
      }
      cui_cache: {
        Row: {
          cached_at: string
          cui: string
          result: Json
        }
        Insert: {
          cached_at?: string
          cui: string
          result: Json
        }
        Update: {
          cached_at?: string
          cui?: string
          result?: Json
        }
        Relationships: []
      }
      customer_documents: {
        Row: {
          created_at: string
          crm_document_type: string | null
          customer_id: string
          deal_id: string | null
          dealership_id: string
          description: string | null
          file_name: string
          file_size: number | null
          file_type: string | null
          file_url: string | null
          id: string
          storage_path: string | null
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          crm_document_type?: string | null
          customer_id: string
          deal_id?: string | null
          dealership_id: string
          description?: string | null
          file_name: string
          file_size?: number | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          storage_path?: string | null
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          crm_document_type?: string | null
          customer_id?: string
          deal_id?: string | null
          dealership_id?: string
          description?: string | null
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          file_url?: string | null
          id?: string
          storage_path?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_documents_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_documents_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_documents_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["vanzare_id"]
          },
          {
            foreignKeyName: "customer_documents_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_documents_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_documents_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
        ]
      }
      customer_notes: {
        Row: {
          content: string
          created_at: string | null
          created_by: string | null
          customer_id: string
          dealership_id: string
          id: string
          updated_at: string | null
        }
        Insert: {
          content: string
          created_at?: string | null
          created_by?: string | null
          customer_id: string
          dealership_id: string
          id?: string
          updated_at?: string | null
        }
        Update: {
          content?: string
          created_at?: string | null
          created_by?: string | null
          customer_id?: string
          dealership_id?: string
          id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "customer_notes_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          added_by: string | null
          apartment: string | null
          bank: string | null
          birth_date: string | null
          buget: number | null
          building: string | null
          city: string
          cnp: string | null
          company_name: string | null
          company_name_search: string | null
          competitor: string | null
          contact_email: string | null
          contact_phone: string | null
          contact_same_as_representative: boolean | null
          country: string | null
          county: string | null
          created_at: string | null
          cui: string | null
          customer_category: string | null
          customer_type: string
          data_estimata_cumparare: string | null
          dealership_id: string
          deleted_at: string | null
          driving_license_number: string | null
          email: string
          first_name: string | null
          first_name_search: string | null
          floor: string | null
          gdpr_consent: boolean
          gdpr_consent_date: string | null
          iban: string | null
          id: string
          id_expiry_date: string | null
          id_issue_date: string | null
          id_issued_by: string | null
          id_number: string | null
          id_series: string | null
          last_contact_date: string | null
          last_contacted_by: string | null
          last_name: string | null
          last_name_search: string | null
          lead_source: string | null
          lead_status: string | null
          legal_form: string | null
          marketing_consent: boolean | null
          marketing_consent_channels: string[] | null
          marketing_consent_date: string | null
          model_interes: string | null
          notes: string | null
          phone: string
          phone_normalized: string | null
          postal_code: string | null
          reg_commerce: string | null
          representative_birth_date: string | null
          representative_cnp: string | null
          representative_driving_license: string | null
          representative_first_name: string | null
          representative_id_expiry_date: string | null
          representative_id_issue_date: string | null
          representative_id_issued_by: string | null
          representative_id_number: string | null
          representative_id_series: string | null
          representative_last_name: string | null
          representative_position: string | null
          search_vector: unknown
          secondary_phone: string | null
          staircase: string | null
          street: string | null
          street_number: string | null
          tip_finantare: string | null
          updated_at: string | null
          vat_payer: boolean | null
        }
        Insert: {
          added_by?: string | null
          apartment?: string | null
          bank?: string | null
          birth_date?: string | null
          buget?: number | null
          building?: string | null
          city: string
          cnp?: string | null
          company_name?: string | null
          company_name_search?: string | null
          competitor?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          contact_same_as_representative?: boolean | null
          country?: string | null
          county?: string | null
          created_at?: string | null
          cui?: string | null
          customer_category?: string | null
          customer_type: string
          data_estimata_cumparare?: string | null
          dealership_id: string
          deleted_at?: string | null
          driving_license_number?: string | null
          email: string
          first_name?: string | null
          first_name_search?: string | null
          floor?: string | null
          gdpr_consent?: boolean
          gdpr_consent_date?: string | null
          iban?: string | null
          id?: string
          id_expiry_date?: string | null
          id_issue_date?: string | null
          id_issued_by?: string | null
          id_number?: string | null
          id_series?: string | null
          last_contact_date?: string | null
          last_contacted_by?: string | null
          last_name?: string | null
          last_name_search?: string | null
          lead_source?: string | null
          lead_status?: string | null
          legal_form?: string | null
          marketing_consent?: boolean | null
          marketing_consent_channels?: string[] | null
          marketing_consent_date?: string | null
          model_interes?: string | null
          notes?: string | null
          phone: string
          phone_normalized?: string | null
          postal_code?: string | null
          reg_commerce?: string | null
          representative_birth_date?: string | null
          representative_cnp?: string | null
          representative_driving_license?: string | null
          representative_first_name?: string | null
          representative_id_expiry_date?: string | null
          representative_id_issue_date?: string | null
          representative_id_issued_by?: string | null
          representative_id_number?: string | null
          representative_id_series?: string | null
          representative_last_name?: string | null
          representative_position?: string | null
          search_vector?: unknown
          secondary_phone?: string | null
          staircase?: string | null
          street?: string | null
          street_number?: string | null
          tip_finantare?: string | null
          updated_at?: string | null
          vat_payer?: boolean | null
        }
        Update: {
          added_by?: string | null
          apartment?: string | null
          bank?: string | null
          birth_date?: string | null
          buget?: number | null
          building?: string | null
          city?: string
          cnp?: string | null
          company_name?: string | null
          company_name_search?: string | null
          competitor?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          contact_same_as_representative?: boolean | null
          country?: string | null
          county?: string | null
          created_at?: string | null
          cui?: string | null
          customer_category?: string | null
          customer_type?: string
          data_estimata_cumparare?: string | null
          dealership_id?: string
          deleted_at?: string | null
          driving_license_number?: string | null
          email?: string
          first_name?: string | null
          first_name_search?: string | null
          floor?: string | null
          gdpr_consent?: boolean
          gdpr_consent_date?: string | null
          iban?: string | null
          id?: string
          id_expiry_date?: string | null
          id_issue_date?: string | null
          id_issued_by?: string | null
          id_number?: string | null
          id_series?: string | null
          last_contact_date?: string | null
          last_contacted_by?: string | null
          last_name?: string | null
          last_name_search?: string | null
          lead_source?: string | null
          lead_status?: string | null
          legal_form?: string | null
          marketing_consent?: boolean | null
          marketing_consent_channels?: string[] | null
          marketing_consent_date?: string | null
          model_interes?: string | null
          notes?: string | null
          phone?: string
          phone_normalized?: string | null
          postal_code?: string | null
          reg_commerce?: string | null
          representative_birth_date?: string | null
          representative_cnp?: string | null
          representative_driving_license?: string | null
          representative_first_name?: string | null
          representative_id_expiry_date?: string | null
          representative_id_issue_date?: string | null
          representative_id_issued_by?: string | null
          representative_id_number?: string | null
          representative_id_series?: string | null
          representative_last_name?: string | null
          representative_position?: string | null
          search_vector?: unknown
          secondary_phone?: string | null
          staircase?: string | null
          street?: string | null
          street_number?: string | null
          tip_finantare?: string | null
          updated_at?: string | null
          vat_payer?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "customers_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_last_contacted_by_fkey"
            columns: ["last_contacted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_last_contacted_by_fkey"
            columns: ["last_contacted_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
        ]
      }
      deal_notes: {
        Row: {
          content: string
          created_at: string
          created_by: string | null
          deal_id: string
          dealership_id: string
          id: string
          updated_at: string
        }
        Insert: {
          content: string
          created_at?: string
          created_by?: string | null
          deal_id: string
          dealership_id: string
          id?: string
          updated_at?: string
        }
        Update: {
          content?: string
          created_at?: string
          created_by?: string | null
          deal_id?: string
          dealership_id?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "deal_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "deal_notes_deal_id_fkey"
            columns: ["deal_id"]
            isOneToOne: false
            referencedRelation: "sales_pipeline"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deal_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      dealership_document_templates: {
        Row: {
          body_html: string | null
          body_json: Json | null
          created_at: string
          created_by: string | null
          dealership_id: string | null
          document_type: string
          id: string
          is_active: boolean
          updated_at: string
          updated_by: string | null
          version: number
        }
        Insert: {
          body_html?: string | null
          body_json?: Json | null
          created_at?: string
          created_by?: string | null
          dealership_id?: string | null
          document_type: string
          id?: string
          is_active?: boolean
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Update: {
          body_html?: string | null
          body_json?: Json | null
          created_at?: string
          created_by?: string | null
          dealership_id?: string | null
          document_type?: string
          id?: string
          is_active?: boolean
          updated_at?: string
          updated_by?: string | null
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "dealership_document_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_document_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "dealership_document_templates_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_document_templates_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_document_templates_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_document_templates_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_document_templates_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
        ]
      }
      dealership_features: {
        Row: {
          config: Json | null
          created_at: string | null
          dealership_id: string
          enabled: boolean | null
          enabled_at: string | null
          enabled_by: string | null
          feature_code: string
          id: string
          notes: string | null
          updated_at: string | null
        }
        Insert: {
          config?: Json | null
          created_at?: string | null
          dealership_id: string
          enabled?: boolean | null
          enabled_at?: string | null
          enabled_by?: string | null
          feature_code: string
          id?: string
          notes?: string | null
          updated_at?: string | null
        }
        Update: {
          config?: Json | null
          created_at?: string | null
          dealership_id?: string
          enabled?: boolean | null
          enabled_at?: string | null
          enabled_by?: string | null
          feature_code?: string
          id?: string
          notes?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dealership_features_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_features_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_features_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      dealership_settings: {
        Row: {
          anaf_client_id: string | null
          anaf_conectat_la: string | null
          anaf_token_type: string
          anaf_verificare_mesaj: string | null
          anaf_verificare_ok: boolean | null
          anaf_verificat_la: string | null
          contract_template: Json | null
          created_at: string | null
          custom_clauses: string[] | null
          dealership_id: string
          id: string
          logo_url: string | null
          signature_default_mode: string | null
          signature_drawn_url: string | null
          signature_typed_font: string | null
          signature_typed_text: string | null
          signature_url: string | null
          spv_last_sync_count: number | null
          spv_last_synced_at: string | null
          spv_test_mode: boolean
          spv_token_expires_at: string | null
          spv_token_saved_at: string | null
          updated_at: string | null
        }
        Insert: {
          anaf_client_id?: string | null
          anaf_conectat_la?: string | null
          anaf_token_type?: string
          anaf_verificare_mesaj?: string | null
          anaf_verificare_ok?: boolean | null
          anaf_verificat_la?: string | null
          contract_template?: Json | null
          created_at?: string | null
          custom_clauses?: string[] | null
          dealership_id: string
          id?: string
          logo_url?: string | null
          signature_default_mode?: string | null
          signature_drawn_url?: string | null
          signature_typed_font?: string | null
          signature_typed_text?: string | null
          signature_url?: string | null
          spv_last_sync_count?: number | null
          spv_last_synced_at?: string | null
          spv_test_mode?: boolean
          spv_token_expires_at?: string | null
          spv_token_saved_at?: string | null
          updated_at?: string | null
        }
        Update: {
          anaf_client_id?: string | null
          anaf_conectat_la?: string | null
          anaf_token_type?: string
          anaf_verificare_mesaj?: string | null
          anaf_verificare_ok?: boolean | null
          anaf_verificat_la?: string | null
          contract_template?: Json | null
          created_at?: string | null
          custom_clauses?: string[] | null
          dealership_id?: string
          id?: string
          logo_url?: string | null
          signature_default_mode?: string | null
          signature_drawn_url?: string | null
          signature_typed_font?: string | null
          signature_typed_text?: string | null
          signature_url?: string | null
          spv_last_sync_count?: number | null
          spv_last_synced_at?: string | null
          spv_test_mode?: boolean
          spv_token_expires_at?: string | null
          spv_token_saved_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dealership_settings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_settings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_settings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      dealership_spv_credentials: {
        Row: {
          anaf_client_secret: string | null
          anaf_refresh_token: string | null
          are_client_secret: boolean | null
          are_refresh_token: boolean | null
          are_token: boolean | null
          dealership_id: string
          spv_token: string | null
          updated_at: string
        }
        Insert: {
          anaf_client_secret?: string | null
          anaf_refresh_token?: string | null
          are_client_secret?: boolean | null
          are_refresh_token?: boolean | null
          are_token?: boolean | null
          dealership_id: string
          spv_token?: string | null
          updated_at?: string
        }
        Update: {
          anaf_client_secret?: string | null
          anaf_refresh_token?: string | null
          are_client_secret?: boolean | null
          are_refresh_token?: boolean | null
          are_token?: boolean | null
          dealership_id?: string
          spv_token?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "dealership_spv_credentials_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_spv_credentials_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_spv_credentials_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      dealership_template_uploads: {
        Row: {
          created_at: string
          dealership_id: string
          document_type: string
          file_size: number | null
          id: string
          is_modification_request: boolean
          mime_type: string | null
          modification_notes: string | null
          notes: string | null
          notified_at: string | null
          original_filename: string | null
          processed_at: string | null
          processed_by: string | null
          resulting_template_id: string | null
          status: string
          storage_path: string | null
          target_template_id: string | null
          updated_at: string
          uploaded_at: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          dealership_id: string
          document_type: string
          file_size?: number | null
          id?: string
          is_modification_request?: boolean
          mime_type?: string | null
          modification_notes?: string | null
          notes?: string | null
          notified_at?: string | null
          original_filename?: string | null
          processed_at?: string | null
          processed_by?: string | null
          resulting_template_id?: string | null
          status?: string
          storage_path?: string | null
          target_template_id?: string | null
          updated_at?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          dealership_id?: string
          document_type?: string
          file_size?: number | null
          id?: string
          is_modification_request?: boolean
          mime_type?: string | null
          modification_notes?: string | null
          notes?: string | null
          notified_at?: string | null
          original_filename?: string | null
          processed_at?: string | null
          processed_by?: string | null
          resulting_template_id?: string | null
          status?: string
          storage_path?: string | null
          target_template_id?: string | null
          updated_at?: string
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dealership_template_uploads_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_template_uploads_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_template_uploads_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_template_uploads_processed_by_fkey"
            columns: ["processed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_template_uploads_processed_by_fkey"
            columns: ["processed_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "dealership_template_uploads_resulting_template_id_fkey"
            columns: ["resulting_template_id"]
            isOneToOne: false
            referencedRelation: "dealership_document_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_template_uploads_target_template_id_fkey"
            columns: ["target_template_id"]
            isOneToOne: false
            referencedRelation: "dealership_document_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_template_uploads_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_template_uploads_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
        ]
      }
      dealerships: {
        Row: {
          address: string | null
          bank_accounts: Json
          capital_social: number | null
          city: string | null
          company_name: string
          country: string | null
          county: string | null
          created_at: string | null
          cui: string
          deleted_at: string | null
          email: string
          email_status: string
          email_status_at: string | null
          email_status_reason: string | null
          gamification_period: string
          id: string
          inactiv_din: string | null
          is_active: boolean
          is_platform: boolean
          leaderboard_visible: boolean
          pending_settings_change: Json | null
          phone: string | null
          pipeline_stagnation_thresholds: Json | null
          postal_code: string | null
          reg_commerce: string | null
          representative_id_number: string | null
          representative_id_series: string | null
          representative_name: string | null
          representative_title: string | null
          settings_approval_status:
            | Database["public"]["Enums"]["approval_status"]
            | null
          settings_change_requested_at: string | null
          status: string
          subscription_end_date: string | null
          subscription_start_date: string | null
          subscription_status: string | null
          updated_at: string | null
          vat_payer: boolean | null
          website: string | null
        }
        Insert: {
          address?: string | null
          bank_accounts?: Json
          capital_social?: number | null
          city?: string | null
          company_name: string
          country?: string | null
          county?: string | null
          created_at?: string | null
          cui: string
          deleted_at?: string | null
          email: string
          email_status?: string
          email_status_at?: string | null
          email_status_reason?: string | null
          gamification_period?: string
          id?: string
          inactiv_din?: string | null
          is_active?: boolean
          is_platform?: boolean
          leaderboard_visible?: boolean
          pending_settings_change?: Json | null
          phone?: string | null
          pipeline_stagnation_thresholds?: Json | null
          postal_code?: string | null
          reg_commerce?: string | null
          representative_id_number?: string | null
          representative_id_series?: string | null
          representative_name?: string | null
          representative_title?: string | null
          settings_approval_status?:
            | Database["public"]["Enums"]["approval_status"]
            | null
          settings_change_requested_at?: string | null
          status?: string
          subscription_end_date?: string | null
          subscription_start_date?: string | null
          subscription_status?: string | null
          updated_at?: string | null
          vat_payer?: boolean | null
          website?: string | null
        }
        Update: {
          address?: string | null
          bank_accounts?: Json
          capital_social?: number | null
          city?: string | null
          company_name?: string
          country?: string | null
          county?: string | null
          created_at?: string | null
          cui?: string
          deleted_at?: string | null
          email?: string
          email_status?: string
          email_status_at?: string | null
          email_status_reason?: string | null
          gamification_period?: string
          id?: string
          inactiv_din?: string | null
          is_active?: boolean
          is_platform?: boolean
          leaderboard_visible?: boolean
          pending_settings_change?: Json | null
          phone?: string | null
          pipeline_stagnation_thresholds?: Json | null
          postal_code?: string | null
          reg_commerce?: string | null
          representative_id_number?: string | null
          representative_id_series?: string | null
          representative_name?: string | null
          representative_title?: string | null
          settings_approval_status?:
            | Database["public"]["Enums"]["approval_status"]
            | null
          settings_change_requested_at?: string | null
          status?: string
          subscription_end_date?: string | null
          subscription_start_date?: string | null
          subscription_status?: string | null
          updated_at?: string | null
          vat_payer?: boolean | null
          website?: string | null
        }
        Relationships: []
      }
      document_series: {
        Row: {
          created_at: string
          dealership_id: string
          document_type: string
          id: string
          next_number: number
          padding: number
          prefix: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          dealership_id: string
          document_type: string
          id?: string
          next_number?: number
          padding?: number
          prefix?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          dealership_id?: string
          document_type?: string
          id?: string
          next_number?: number
          padding?: number
          prefix?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_series_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_series_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_series_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      document_types: {
        Row: {
          category: string | null
          created_at: string
          created_by: string | null
          dealership_id: string | null
          description: string | null
          display_order: number
          icon: string | null
          id: string
          is_active: boolean
          label: string
          requires_car: boolean
          requires_customer: boolean
          slug: string
          updated_at: string
        }
        Insert: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          dealership_id?: string | null
          description?: string | null
          display_order?: number
          icon?: string | null
          id?: string
          is_active?: boolean
          label: string
          requires_car?: boolean
          requires_customer?: boolean
          slug: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          created_at?: string
          created_by?: string | null
          dealership_id?: string | null
          description?: string | null
          display_order?: number
          icon?: string | null
          id?: string
          is_active?: boolean
          label?: string
          requires_car?: boolean
          requires_customer?: boolean
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_types_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_types_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "document_types_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_types_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_types_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      emailuri_inactivitate: {
        Row: {
          catre: string | null
          ciclu_din: string
          creat_la: string
          dealership_id: string
          id: string
          resend_id: string | null
          starea: string
          ziua: number
        }
        Insert: {
          catre?: string | null
          ciclu_din: string
          creat_la?: string
          dealership_id: string
          id?: string
          resend_id?: string | null
          starea: string
          ziua: number
        }
        Update: {
          catre?: string | null
          ciclu_din?: string
          creat_la?: string
          dealership_id?: string
          id?: string
          resend_id?: string | null
          starea?: string
          ziua?: number
        }
        Relationships: [
          {
            foreignKeyName: "emailuri_inactivitate_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emailuri_inactivitate_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "emailuri_inactivitate_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      esecuri_facturare_abonament: {
        Row: {
          cod: string | null
          dealership_id: string
          id: string
          incercari: number
          incercat_la: string
          motiv: string
          rezolvat_la: string | null
          stripe_invoice_id: string
        }
        Insert: {
          cod?: string | null
          dealership_id: string
          id?: string
          incercari?: number
          incercat_la?: string
          motiv: string
          rezolvat_la?: string | null
          stripe_invoice_id: string
        }
        Update: {
          cod?: string | null
          dealership_id?: string
          id?: string
          incercari?: number
          incercat_la?: string
          motiv?: string
          rezolvat_la?: string | null
          stripe_invoice_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "esecuri_facturare_abonament_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "esecuri_facturare_abonament_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "esecuri_facturare_abonament_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_definitions: {
        Row: {
          code: string
          created_at: string | null
          description: string | null
          id: string
          is_premium: boolean | null
          name: string
        }
        Insert: {
          code: string
          created_at?: string | null
          description?: string | null
          id?: string
          is_premium?: boolean | null
          name: string
        }
        Update: {
          code?: string
          created_at?: string | null
          description?: string | null
          id?: string
          is_premium?: boolean | null
          name?: string
        }
        Relationships: []
      }
      inchideri_alerte_documente: {
        Row: {
          car_id: string
          data_expirare: string
          dealership_id: string
          destinatar_id: string | null
          id: string
          inchis_de: string | null
          inchis_la: string
          la_client: boolean
          tip: string
        }
        Insert: {
          car_id: string
          data_expirare: string
          dealership_id: string
          destinatar_id?: string | null
          id?: string
          inchis_de?: string | null
          inchis_la?: string
          la_client: boolean
          tip: string
        }
        Update: {
          car_id?: string
          data_expirare?: string
          dealership_id?: string
          destinatar_id?: string | null
          id?: string
          inchis_de?: string | null
          inchis_la?: string
          la_client?: boolean
          tip?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_inchideri_masina_firmei"
            columns: ["car_id", "dealership_id"]
            isOneToOne: false
            referencedRelation: "cars"
            referencedColumns: ["id", "dealership_id"]
          },
          {
            foreignKeyName: "fk_inchideri_masina_firmei"
            columns: ["car_id", "dealership_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["car_id", "dealership_id"]
          },
          {
            foreignKeyName: "inchideri_alerte_documente_destinatar_id_fkey"
            columns: ["destinatar_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inchideri_alerte_documente_inchis_de_fkey"
            columns: ["inchis_de"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inchideri_alerte_documente_inchis_de_fkey"
            columns: ["inchis_de"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
        ]
      }
      intrastat_reports: {
        Row: {
          created_at: string
          created_by: string
          dealership_id: string
          filter_country: string | null
          flow: string
          id: string
          report_month: string | null
          row_count: number
          snapshot_data: Json
          total_value: number | null
        }
        Insert: {
          created_at?: string
          created_by: string
          dealership_id: string
          filter_country?: string | null
          flow: string
          id?: string
          report_month?: string | null
          row_count?: number
          snapshot_data: Json
          total_value?: number | null
        }
        Update: {
          created_at?: string
          created_by?: string
          dealership_id?: string
          filter_country?: string | null
          flow?: string
          id?: string
          report_month?: string | null
          row_count?: number
          snapshot_data?: Json
          total_value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "intrastat_reports_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intrastat_reports_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "intrastat_reports_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_lines: {
        Row: {
          created_at: string
          description: string
          discount_amount: number | null
          id: string
          invoice_id: string
          line_no: number
          line_total: number
          quantity: number
          unit_code: string
          unit_price: number
          vat_amount: number
          vat_rate: number
          vin: string | null
        }
        Insert: {
          created_at?: string
          description: string
          discount_amount?: number | null
          id?: string
          invoice_id: string
          line_no: number
          line_total: number
          quantity?: number
          unit_code?: string
          unit_price: number
          vat_amount?: number
          vat_rate?: number
          vin?: string | null
        }
        Update: {
          created_at?: string
          description?: string
          discount_amount?: number | null
          id?: string
          invoice_id?: string
          line_no?: number
          line_total?: number
          quantity?: number
          unit_code?: string
          unit_price?: number
          vat_amount?: number
          vat_rate?: number
          vin?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_notes: {
        Row: {
          content: string
          created_at: string | null
          created_by: string
          dealership_id: string
          id: string
          invoice_id: string
          updated_at: string | null
        }
        Insert: {
          content: string
          created_at?: string | null
          created_by: string
          dealership_id: string
          id?: string
          invoice_id: string
          updated_at?: string | null
        }
        Update: {
          content?: string
          created_at?: string | null
          created_by?: string
          dealership_id?: string
          id?: string
          invoice_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoice_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "invoice_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_notes_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_series: {
        Row: {
          created_at: string
          current_number: number
          dealership_id: string
          declared_at: string | null
          description: string | null
          id: string
          is_active: boolean
          prefix: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          current_number?: number
          dealership_id: string
          declared_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          prefix: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          current_number?: number
          dealership_id?: string
          declared_at?: string | null
          description?: string | null
          id?: string
          is_active?: boolean
          prefix?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_series_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_series_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_series_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          anaf_error_message: string | null
          anaf_index_incarcare: string | null
          anaf_status: string
          anaf_upload_time: string | null
          created_at: string
          created_by: string | null
          currency: string
          customer_address: string | null
          customer_city: string | null
          customer_cnp: string | null
          customer_county: string | null
          customer_cui: string | null
          customer_email: string | null
          customer_id: string | null
          customer_name: string
          customer_phone: string | null
          dealership_id: string
          deleted_at: string | null
          due_date: string | null
          exchange_rate_used: number | null
          id: string
          invoice_number: string
          invoice_type: string
          issue_date: string
          notes: string | null
          original_invoice_id: string | null
          paid_at: string | null
          payment_method: string | null
          payment_terms: string | null
          regim_marja: boolean
          sale_id: string | null
          series_id: string | null
          service_order_id: string | null
          service_period_end: string | null
          service_period_start: string | null
          storno_reason: string | null
          stripe_hosted_invoice_url: string | null
          stripe_invoice_id: string | null
          subscription_id: string | null
          supplier_address: string | null
          supplier_bank: string | null
          supplier_bank_accounts: Json | null
          supplier_capital_social: number | null
          supplier_city: string | null
          supplier_county: string | null
          supplier_cui: string
          supplier_email: string | null
          supplier_iban: string | null
          supplier_logo_url: string | null
          supplier_name: string
          supplier_phone: string | null
          supplier_reg_com: string | null
          total_with_vat: number
          total_without_vat: number
          updated_at: string
          vat_total: number
          xml_storage_path: string | null
        }
        Insert: {
          anaf_error_message?: string | null
          anaf_index_incarcare?: string | null
          anaf_status?: string
          anaf_upload_time?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_address?: string | null
          customer_city?: string | null
          customer_cnp?: string | null
          customer_county?: string | null
          customer_cui?: string | null
          customer_email?: string | null
          customer_id?: string | null
          customer_name: string
          customer_phone?: string | null
          dealership_id: string
          deleted_at?: string | null
          due_date?: string | null
          exchange_rate_used?: number | null
          id?: string
          invoice_number: string
          invoice_type?: string
          issue_date?: string
          notes?: string | null
          original_invoice_id?: string | null
          paid_at?: string | null
          payment_method?: string | null
          payment_terms?: string | null
          regim_marja?: boolean
          sale_id?: string | null
          series_id?: string | null
          service_order_id?: string | null
          service_period_end?: string | null
          service_period_start?: string | null
          storno_reason?: string | null
          stripe_hosted_invoice_url?: string | null
          stripe_invoice_id?: string | null
          subscription_id?: string | null
          supplier_address?: string | null
          supplier_bank?: string | null
          supplier_bank_accounts?: Json | null
          supplier_capital_social?: number | null
          supplier_city?: string | null
          supplier_county?: string | null
          supplier_cui: string
          supplier_email?: string | null
          supplier_iban?: string | null
          supplier_logo_url?: string | null
          supplier_name: string
          supplier_phone?: string | null
          supplier_reg_com?: string | null
          total_with_vat?: number
          total_without_vat?: number
          updated_at?: string
          vat_total?: number
          xml_storage_path?: string | null
        }
        Update: {
          anaf_error_message?: string | null
          anaf_index_incarcare?: string | null
          anaf_status?: string
          anaf_upload_time?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          customer_address?: string | null
          customer_city?: string | null
          customer_cnp?: string | null
          customer_county?: string | null
          customer_cui?: string | null
          customer_email?: string | null
          customer_id?: string | null
          customer_name?: string
          customer_phone?: string | null
          dealership_id?: string
          deleted_at?: string | null
          due_date?: string | null
          exchange_rate_used?: number | null
          id?: string
          invoice_number?: string
          invoice_type?: string
          issue_date?: string
          notes?: string | null
          original_invoice_id?: string | null
          paid_at?: string | null
          payment_method?: string | null
          payment_terms?: string | null
          regim_marja?: boolean
          sale_id?: string | null
          series_id?: string | null
          service_order_id?: string | null
          service_period_end?: string | null
          service_period_start?: string | null
          storno_reason?: string | null
          stripe_hosted_invoice_url?: string | null
          stripe_invoice_id?: string | null
          subscription_id?: string | null
          supplier_address?: string | null
          supplier_bank?: string | null
          supplier_bank_accounts?: Json | null
          supplier_capital_social?: number | null
          supplier_city?: string | null
          supplier_county?: string | null
          supplier_cui?: string
          supplier_email?: string | null
          supplier_iban?: string | null
          supplier_logo_url?: string | null
          supplier_name?: string
          supplier_phone?: string | null
          supplier_reg_com?: string | null
          total_with_vat?: number
          total_without_vat?: number
          updated_at?: string
          vat_total?: number
          xml_storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_original_invoice_id_fkey"
            columns: ["original_invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["vanzare_id"]
          },
          {
            foreignKeyName: "invoices_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "invoice_series"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_service_order_id_fkey"
            columns: ["service_order_id"]
            isOneToOne: false
            referencedRelation: "service_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      login_history: {
        Row: {
          action: string
          created_at: string
          id: string
          ip_address: string | null
          user_agent: string | null
          user_id: string
        }
        Insert: {
          action?: string
          created_at?: string
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          ip_address?: string | null
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      mese_de_schelarie: {
        Row: {
          adaugata_la: string
          de_ce: string
          masa: string
        }
        Insert: {
          adaugata_la?: string
          de_ce: string
          masa: string
        }
        Update: {
          adaugata_la?: string
          de_ce?: string
          masa?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          action_label: string | null
          action_url: string | null
          created_at: string | null
          dealership_id: string | null
          id: string
          is_read: boolean | null
          message: string
          read_at: string | null
          related_entity_id: string | null
          related_entity_type: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id: string | null
        }
        Insert: {
          action_label?: string | null
          action_url?: string | null
          created_at?: string | null
          dealership_id?: string | null
          id?: string
          is_read?: boolean | null
          message: string
          read_at?: string | null
          related_entity_id?: string | null
          related_entity_type?: string | null
          title: string
          type: Database["public"]["Enums"]["notification_type"]
          user_id?: string | null
        }
        Update: {
          action_label?: string | null
          action_url?: string | null
          created_at?: string | null
          dealership_id?: string | null
          id?: string
          is_read?: boolean | null
          message?: string
          read_at?: string | null
          related_entity_id?: string | null
          related_entity_type?: string | null
          title?: string
          type?: Database["public"]["Enums"]["notification_type"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notifications_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      numerele_date: {
        Row: {
          an: number
          dealership_id: string
          fel: string
          ultimul: number
          updated_at: string
        }
        Insert: {
          an: number
          dealership_id: string
          fel: string
          ultimul?: number
          updated_at?: string
        }
        Update: {
          an?: number
          dealership_id?: string
          fel?: string
          ultimul?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "numerele_date_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "numerele_date_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "numerele_date_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_progress: {
        Row: {
          completed_at: string | null
          completed_steps: number | null
          created_at: string | null
          dealership_id: string
          id: string
          is_complete: boolean | null
          step_branding: boolean | null
          step_company_info: boolean | null
          step_first_car: boolean | null
          step_first_customer: boolean | null
          step_fiscal_data: boolean | null
          step_invite_agent: boolean | null
          step_payment_method: boolean | null
          total_steps: number | null
          updated_at: string | null
        }
        Insert: {
          completed_at?: string | null
          completed_steps?: number | null
          created_at?: string | null
          dealership_id: string
          id?: string
          is_complete?: boolean | null
          step_branding?: boolean | null
          step_company_info?: boolean | null
          step_first_car?: boolean | null
          step_first_customer?: boolean | null
          step_fiscal_data?: boolean | null
          step_invite_agent?: boolean | null
          step_payment_method?: boolean | null
          total_steps?: number | null
          updated_at?: string | null
        }
        Update: {
          completed_at?: string | null
          completed_steps?: number | null
          created_at?: string | null
          dealership_id?: string
          id?: string
          is_complete?: boolean | null
          step_branding?: boolean | null
          step_company_info?: boolean | null
          step_first_car?: boolean | null
          step_first_customer?: boolean | null
          step_fiscal_data?: boolean | null
          step_invite_agent?: boolean | null
          step_payment_method?: boolean | null
          total_steps?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_progress_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onboarding_progress_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onboarding_progress_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          created_by: string | null
          cui_firma: string | null
          dealership_id: string | null
          denumire_firma: string | null
          email: string
          first_name: string | null
          full_name: string
          id: string
          is_active: boolean | null
          language: string | null
          last_login: string | null
          last_name: string | null
          phone: string | null
          position: string | null
          updated_at: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          created_by?: string | null
          cui_firma?: string | null
          dealership_id?: string | null
          denumire_firma?: string | null
          email: string
          first_name?: string | null
          full_name: string
          id: string
          is_active?: boolean | null
          language?: string | null
          last_login?: string | null
          last_name?: string | null
          phone?: string | null
          position?: string | null
          updated_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          created_by?: string | null
          cui_firma?: string | null
          dealership_id?: string | null
          denumire_firma?: string | null
          email?: string
          first_name?: string | null
          full_name?: string
          id?: string
          is_active?: boolean | null
          language?: string | null
          last_login?: string | null
          last_name?: string | null
          phone?: string | null
          position?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "profiles_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          key: string
          request_count: number
          window_start: string
        }
        Insert: {
          key: string
          request_count?: number
          window_start?: string
        }
        Update: {
          key?: string
          request_count?: number
          window_start?: string
        }
        Relationships: []
      }
      received_invoices: {
        Row: {
          anaf_created_at: string | null
          anaf_message_id: string
          anaf_upload_index: string | null
          created_at: string
          currency: string | null
          customer_id: string | null
          dealership_id: string
          downloaded_at: string | null
          id: string
          import_error: string | null
          invoice_date: string | null
          invoice_number: string | null
          message_details: string | null
          message_type: string
          processed_at: string | null
          receiver_cui: string | null
          sender_cui: string | null
          status: string
          supplier_name: string | null
          total_with_vat: number | null
          total_without_vat: number | null
          updated_at: string
          vat_total: number | null
          xml_storage_path: string | null
        }
        Insert: {
          anaf_created_at?: string | null
          anaf_message_id: string
          anaf_upload_index?: string | null
          created_at?: string
          currency?: string | null
          customer_id?: string | null
          dealership_id: string
          downloaded_at?: string | null
          id?: string
          import_error?: string | null
          invoice_date?: string | null
          invoice_number?: string | null
          message_details?: string | null
          message_type?: string
          processed_at?: string | null
          receiver_cui?: string | null
          sender_cui?: string | null
          status?: string
          supplier_name?: string | null
          total_with_vat?: number | null
          total_without_vat?: number | null
          updated_at?: string
          vat_total?: number | null
          xml_storage_path?: string | null
        }
        Update: {
          anaf_created_at?: string | null
          anaf_message_id?: string
          anaf_upload_index?: string | null
          created_at?: string
          currency?: string | null
          customer_id?: string | null
          dealership_id?: string
          downloaded_at?: string | null
          id?: string
          import_error?: string | null
          invoice_date?: string | null
          invoice_number?: string | null
          message_details?: string | null
          message_type?: string
          processed_at?: string | null
          receiver_cui?: string | null
          sender_cui?: string | null
          status?: string
          supplier_name?: string | null
          total_with_vat?: number | null
          total_without_vat?: number | null
          updated_at?: string
          vat_total?: number | null
          xml_storage_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "received_invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "received_invoices_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "received_invoices_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "received_invoices_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      registrul_pastrarii: {
        Row: {
          adaugata_la: string
          ce_tine: string
          clasa: string
          coloana_data: string | null
          conditie: string | null
          de_ce: string
          masa: string
          nesigur: boolean
          regula: string
          risc: string | null
          termen_luni: number | null
        }
        Insert: {
          adaugata_la?: string
          ce_tine: string
          clasa: string
          coloana_data?: string | null
          conditie?: string | null
          de_ce: string
          masa: string
          nesigur?: boolean
          regula?: string
          risc?: string | null
          termen_luni?: number | null
        }
        Update: {
          adaugata_la?: string
          ce_tine?: string
          clasa?: string
          coloana_data?: string | null
          conditie?: string | null
          de_ce?: string
          masa?: string
          nesigur?: boolean
          regula?: string
          risc?: string | null
          termen_luni?: number | null
        }
        Relationships: []
      }
      sale_documents: {
        Row: {
          created_at: string
          crm_document_type: string | null
          dealership_id: string
          description: string | null
          file_name: string
          file_size: number | null
          file_type: string | null
          id: string
          sale_id: string
          storage_path: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          crm_document_type?: string | null
          dealership_id: string
          description?: string | null
          file_name: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          sale_id: string
          storage_path: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          crm_document_type?: string | null
          dealership_id?: string
          description?: string | null
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          id?: string
          sale_id?: string
          storage_path?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sale_documents_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_documents_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_documents_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_documents_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_documents_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["vanzare_id"]
          },
          {
            foreignKeyName: "sale_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
        ]
      }
      sale_notes: {
        Row: {
          content: string
          created_at: string | null
          created_by: string
          dealership_id: string
          id: string
          sale_id: string
          updated_at: string | null
        }
        Insert: {
          content: string
          created_at?: string | null
          created_by: string
          dealership_id: string
          id?: string
          sale_id: string
          updated_at?: string | null
        }
        Update: {
          content?: string
          created_at?: string | null
          created_by?: string
          dealership_id?: string
          id?: string
          sale_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sale_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "sale_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_notes_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_notes_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["vanzare_id"]
          },
        ]
      }
      sale_payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string
          currency: string
          dealership_id: string
          exchange_rate: number | null
          id: string
          invoice_number: string | null
          notes: string | null
          payment_date: string
          payment_method: string
          rate_date: string | null
          rate_mode: string | null
          receipt_number: string | null
          sale_id: string
          type: string
          updated_at: string
        }
        Insert: {
          amount: number
          created_at?: string
          created_by: string
          currency?: string
          dealership_id: string
          exchange_rate?: number | null
          id?: string
          invoice_number?: string | null
          notes?: string | null
          payment_date?: string
          payment_method: string
          rate_date?: string | null
          rate_mode?: string | null
          receipt_number?: string | null
          sale_id: string
          type?: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string
          currency?: string
          dealership_id?: string
          exchange_rate?: number | null
          id?: string
          invoice_number?: string | null
          notes?: string | null
          payment_date?: string
          payment_method?: string
          rate_date?: string | null
          rate_mode?: string | null
          receipt_number?: string | null
          sale_id?: string
          type?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_sale_payment_creator"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_sale_payment_creator"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "fk_sale_payment_sale"
            columns: ["sale_id", "dealership_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id", "dealership_id"]
          },
        ]
      }
      sale_status_transitions: {
        Row: {
          actor_role: Database["public"]["Enums"]["app_role"] | null
          actor_user_id: string | null
          after_snapshot: Json | null
          before_snapshot: Json | null
          created_at: string
          dealership_id: string
          from_status: string | null
          id: string
          reason: string | null
          reason_detail: string | null
          sale_id: string
          to_status: string
        }
        Insert: {
          actor_role?: Database["public"]["Enums"]["app_role"] | null
          actor_user_id?: string | null
          after_snapshot?: Json | null
          before_snapshot?: Json | null
          created_at?: string
          dealership_id: string
          from_status?: string | null
          id?: string
          reason?: string | null
          reason_detail?: string | null
          sale_id: string
          to_status: string
        }
        Update: {
          actor_role?: Database["public"]["Enums"]["app_role"] | null
          actor_user_id?: string | null
          after_snapshot?: Json | null
          before_snapshot?: Json | null
          created_at?: string
          dealership_id?: string
          from_status?: string | null
          id?: string
          reason?: string | null
          reason_detail?: string | null
          sale_id?: string
          to_status?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_status_transitions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_status_transitions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_status_transitions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_status_transitions_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_status_transitions_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["vanzare_id"]
          },
        ]
      }
      sales: {
        Row: {
          actual_delivery_date: string | null
          agent_id: string
          cancellation_reason: string | null
          cancelled_at: string | null
          car_id: string | null
          contract_id: string | null
          contract_signed_at: string | null
          created_at: string
          customer_id: string
          deal_probability: number | null
          dealership_id: string
          deleted_at: string | null
          delivery_address: string | null
          delivery_notes: string | null
          delivery_type: string | null
          detailing_done: boolean
          discount_amount: number
          docs_completed_at: string | null
          docs_started_at: string | null
          estimated_delivery_date: string | null
          etransport_data: Json | null
          etransport_error: string | null
          etransport_sent_at: string | null
          etransport_status: string | null
          etransport_uit: string | null
          etransport_upload_id: string | null
          financing_details: Json | null
          financing_status: string | null
          financing_type: string | null
          first_payment_at: string | null
          fully_paid_at: string | null
          handover_signed: boolean
          id: string
          invoice_issued: boolean
          is_financially_secured: boolean
          lead_source: string | null
          list_price: number | null
          lost_reason: string | null
          lost_reason_detail: string | null
          monthly_rate: number | null
          notes: string | null
          payment_method: string | null
          pdi_done: boolean
          pipeline_deal_id: string | null
          plates_done: boolean
          prep_completed_at: string | null
          prep_started_at: string | null
          rca_issued: boolean
          referred_by_customer_id: string | null
          remaining_amount: number | null
          sale_price: number
          sale_type: string | null
          status: string
          substatus: Json
          total_paid: number
          updated_at: string
          version: number
        }
        Insert: {
          actual_delivery_date?: string | null
          agent_id: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          car_id?: string | null
          contract_id?: string | null
          contract_signed_at?: string | null
          created_at?: string
          customer_id: string
          deal_probability?: number | null
          dealership_id: string
          deleted_at?: string | null
          delivery_address?: string | null
          delivery_notes?: string | null
          delivery_type?: string | null
          detailing_done?: boolean
          discount_amount?: number
          docs_completed_at?: string | null
          docs_started_at?: string | null
          estimated_delivery_date?: string | null
          etransport_data?: Json | null
          etransport_error?: string | null
          etransport_sent_at?: string | null
          etransport_status?: string | null
          etransport_uit?: string | null
          etransport_upload_id?: string | null
          financing_details?: Json | null
          financing_status?: string | null
          financing_type?: string | null
          first_payment_at?: string | null
          fully_paid_at?: string | null
          handover_signed?: boolean
          id?: string
          invoice_issued?: boolean
          is_financially_secured?: boolean
          lead_source?: string | null
          list_price?: number | null
          lost_reason?: string | null
          lost_reason_detail?: string | null
          monthly_rate?: number | null
          notes?: string | null
          payment_method?: string | null
          pdi_done?: boolean
          pipeline_deal_id?: string | null
          plates_done?: boolean
          prep_completed_at?: string | null
          prep_started_at?: string | null
          rca_issued?: boolean
          referred_by_customer_id?: string | null
          remaining_amount?: number | null
          sale_price: number
          sale_type?: string | null
          status?: string
          substatus?: Json
          total_paid?: number
          updated_at?: string
          version?: number
        }
        Update: {
          actual_delivery_date?: string | null
          agent_id?: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          car_id?: string | null
          contract_id?: string | null
          contract_signed_at?: string | null
          created_at?: string
          customer_id?: string
          deal_probability?: number | null
          dealership_id?: string
          deleted_at?: string | null
          delivery_address?: string | null
          delivery_notes?: string | null
          delivery_type?: string | null
          detailing_done?: boolean
          discount_amount?: number
          docs_completed_at?: string | null
          docs_started_at?: string | null
          estimated_delivery_date?: string | null
          etransport_data?: Json | null
          etransport_error?: string | null
          etransport_sent_at?: string | null
          etransport_status?: string | null
          etransport_uit?: string | null
          etransport_upload_id?: string | null
          financing_details?: Json | null
          financing_status?: string | null
          financing_type?: string | null
          first_payment_at?: string | null
          fully_paid_at?: string | null
          handover_signed?: boolean
          id?: string
          invoice_issued?: boolean
          is_financially_secured?: boolean
          lead_source?: string | null
          list_price?: number | null
          lost_reason?: string | null
          lost_reason_detail?: string | null
          monthly_rate?: number | null
          notes?: string | null
          payment_method?: string | null
          pdi_done?: boolean
          pipeline_deal_id?: string | null
          plates_done?: boolean
          prep_completed_at?: string | null
          prep_started_at?: string | null
          rca_issued?: boolean
          referred_by_customer_id?: string | null
          remaining_amount?: number | null
          sale_price?: number
          sale_type?: string | null
          status?: string
          substatus?: Json
          total_paid?: number
          updated_at?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "fk_sale_agent"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "fk_sale_agent"
            columns: ["agent_id"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "sales_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "cars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["car_id"]
          },
          {
            foreignKeyName: "sales_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_pipeline_deal_id_fkey"
            columns: ["pipeline_deal_id"]
            isOneToOne: true
            referencedRelation: "sales_pipeline"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_referred_by_customer_id_fkey"
            columns: ["referred_by_customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      sales_pipeline: {
        Row: {
          assigned_to: string
          car_id: string | null
          car_make: string | null
          car_model: string | null
          car_year: number | null
          closed_date: string | null
          created_at: string | null
          customer_id: string
          deal_name: string
          dealership_id: string
          deleted_at: string | null
          expected_price: number | null
          follow_up_date: string | null
          id: string
          loss_reason: string | null
          notes: string | null
          priority: string | null
          probability_percentage: number | null
          source: string | null
          stage: string | null
          stage_changed_at: string | null
          updated_at: string | null
        }
        Insert: {
          assigned_to: string
          car_id?: string | null
          car_make?: string | null
          car_model?: string | null
          car_year?: number | null
          closed_date?: string | null
          created_at?: string | null
          customer_id: string
          deal_name: string
          dealership_id: string
          deleted_at?: string | null
          expected_price?: number | null
          follow_up_date?: string | null
          id?: string
          loss_reason?: string | null
          notes?: string | null
          priority?: string | null
          probability_percentage?: number | null
          source?: string | null
          stage?: string | null
          stage_changed_at?: string | null
          updated_at?: string | null
        }
        Update: {
          assigned_to?: string
          car_id?: string | null
          car_make?: string | null
          car_model?: string | null
          car_year?: number | null
          closed_date?: string | null
          created_at?: string | null
          customer_id?: string
          deal_name?: string
          dealership_id?: string
          deleted_at?: string | null
          expected_price?: number | null
          follow_up_date?: string | null
          id?: string
          loss_reason?: string | null
          notes?: string | null
          priority?: string | null
          probability_percentage?: number | null
          source?: string | null
          stage?: string | null
          stage_changed_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sales_pipeline_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_pipeline_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "sales_pipeline_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "cars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_pipeline_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["car_id"]
          },
          {
            foreignKeyName: "sales_pipeline_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_pipeline_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_pipeline_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_pipeline_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      service_documents: {
        Row: {
          created_at: string
          dealership_id: string
          description: string | null
          file_name: string
          file_size: number | null
          file_type: string | null
          file_url: string
          id: string
          service_order_id: string
          storage_path: string | null
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          dealership_id: string
          description?: string | null
          file_name: string
          file_size?: number | null
          file_type?: string | null
          file_url: string
          id?: string
          service_order_id: string
          storage_path?: string | null
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          dealership_id?: string
          description?: string | null
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          file_url?: string
          id?: string
          service_order_id?: string
          storage_path?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_documents_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_documents_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_documents_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_documents_service_order_id_fkey"
            columns: ["service_order_id"]
            isOneToOne: false
            referencedRelation: "service_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
        ]
      }
      service_items: {
        Row: {
          created_at: string
          description: string
          id: string
          item_type: string
          quantity: number
          service_order_id: string
          sort_order: number
          total_price: number
          unit_price: number
        }
        Insert: {
          created_at?: string
          description: string
          id?: string
          item_type?: string
          quantity?: number
          service_order_id: string
          sort_order?: number
          total_price?: number
          unit_price?: number
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          item_type?: string
          quantity?: number
          service_order_id?: string
          sort_order?: number
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_items_service_order_id_fkey"
            columns: ["service_order_id"]
            isOneToOne: false
            referencedRelation: "service_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      service_notes: {
        Row: {
          content: string
          created_at: string | null
          created_by: string | null
          dealership_id: string
          id: string
          service_order_id: string
          updated_at: string | null
        }
        Insert: {
          content: string
          created_at?: string | null
          created_by?: string | null
          dealership_id: string
          id?: string
          service_order_id: string
          updated_at?: string | null
        }
        Update: {
          content?: string
          created_at?: string | null
          created_by?: string | null
          dealership_id?: string
          id?: string
          service_order_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "service_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_notes_service_order_id_fkey"
            columns: ["service_order_id"]
            isOneToOne: false
            referencedRelation: "service_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      service_orders: {
        Row: {
          car_id: string
          client_request: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          currency: string
          dealership_id: string
          estimated_completion: string | null
          exchange_rate: number | null
          id: string
          km_at_reception: number | null
          labor_total: number
          mechanic_id: string | null
          mechanic_text: string | null
          order_number: string
          parts_total: number
          priority: string
          reception_date: string
          status: string
          title: string | null
          total_amount: number
          updated_at: string
          warranty_until: string | null
        }
        Insert: {
          car_id: string
          client_request?: string | null
          completed_at?: string | null
          created_at?: string
          created_by: string
          currency?: string
          dealership_id: string
          estimated_completion?: string | null
          exchange_rate?: number | null
          id?: string
          km_at_reception?: number | null
          labor_total?: number
          mechanic_id?: string | null
          mechanic_text?: string | null
          order_number: string
          parts_total?: number
          priority?: string
          reception_date?: string
          status?: string
          title?: string | null
          total_amount?: number
          updated_at?: string
          warranty_until?: string | null
        }
        Update: {
          car_id?: string
          client_request?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string
          currency?: string
          dealership_id?: string
          estimated_completion?: string | null
          exchange_rate?: number | null
          id?: string
          km_at_reception?: number | null
          labor_total?: number
          mechanic_id?: string | null
          mechanic_text?: string | null
          order_number?: string
          parts_total?: number
          priority?: string
          reception_date?: string
          status?: string
          title?: string | null
          total_amount?: number
          updated_at?: string
          warranty_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "service_orders_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "cars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_orders_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["car_id"]
          },
          {
            foreignKeyName: "service_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "service_orders_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_orders_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_orders_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_orders_mechanic_id_fkey"
            columns: ["mechanic_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_orders_mechanic_id_fkey"
            columns: ["mechanic_id"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
        ]
      }
      service_parts: {
        Row: {
          created_at: string
          id: string
          part_name: string
          part_number: string | null
          quantity: number
          service_order_id: string
          sort_order: number
          supplier: string | null
          total_price: number
          unit_price: number
        }
        Insert: {
          created_at?: string
          id?: string
          part_name: string
          part_number?: string | null
          quantity?: number
          service_order_id: string
          sort_order?: number
          supplier?: string | null
          total_price?: number
          unit_price?: number
        }
        Update: {
          created_at?: string
          id?: string
          part_name?: string
          part_number?: string | null
          quantity?: number
          service_order_id?: string
          sort_order?: number
          supplier?: string | null
          total_price?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_parts_service_order_id_fkey"
            columns: ["service_order_id"]
            isOneToOne: false
            referencedRelation: "service_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      service_photos: {
        Row: {
          created_at: string
          dealership_id: string
          description: string | null
          file_name: string | null
          file_size: number | null
          id: string
          photo_type: string
          service_order_id: string
          sort_order: number
          storage_path: string
          uploaded_by: string
        }
        Insert: {
          created_at?: string
          dealership_id: string
          description?: string | null
          file_name?: string | null
          file_size?: number | null
          id?: string
          photo_type: string
          service_order_id: string
          sort_order?: number
          storage_path: string
          uploaded_by: string
        }
        Update: {
          created_at?: string
          dealership_id?: string
          description?: string | null
          file_name?: string | null
          file_size?: number | null
          id?: string
          photo_type?: string
          service_order_id?: string
          sort_order?: number
          storage_path?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_photos_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_photos_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_photos_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_photos_service_order_id_fkey"
            columns: ["service_order_id"]
            isOneToOne: false
            referencedRelation: "service_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      stergeri_firme: {
        Row: {
          arhiva: Json | null
          cerut_de: string | null
          conturi: Json
          cui: string | null
          dealership_id: string
          denumire: string | null
          fisiere: number
          id: string
          in_gol: boolean
          inactiv_din: string | null
          izbutit: boolean
          mesaj_90: string | null
          owner_email: string | null
          owner_user_id: string | null
          ramase: Json
          randuri: Json
          stersa_la: string
          zile: number | null
        }
        Insert: {
          arhiva?: Json | null
          cerut_de?: string | null
          conturi?: Json
          cui?: string | null
          dealership_id: string
          denumire?: string | null
          fisiere?: number
          id?: string
          in_gol: boolean
          inactiv_din?: string | null
          izbutit?: boolean
          mesaj_90?: string | null
          owner_email?: string | null
          owner_user_id?: string | null
          ramase?: Json
          randuri?: Json
          stersa_la?: string
          zile?: number | null
        }
        Update: {
          arhiva?: Json | null
          cerut_de?: string | null
          conturi?: Json
          cui?: string | null
          dealership_id?: string
          denumire?: string | null
          fisiere?: number
          id?: string
          in_gol?: boolean
          inactiv_din?: string | null
          izbutit?: boolean
          mesaj_90?: string | null
          owner_email?: string | null
          owner_user_id?: string | null
          ramase?: Json
          randuri?: Json
          stersa_la?: string
          zile?: number | null
        }
        Relationships: []
      }
      stripe_webhook_events: {
        Row: {
          id: string
          processed_at: string | null
          type: string
        }
        Insert: {
          id: string
          processed_at?: string | null
          type: string
        }
        Update: {
          id?: string
          processed_at?: string | null
          type?: string
        }
        Relationships: []
      }
      subscription_plans: {
        Row: {
          billing_interval: string | null
          code: Database["public"]["Enums"]["subscription_plan_type"]
          created_at: string | null
          features: Json | null
          id: string
          is_active: boolean | null
          is_visible: boolean | null
          max_agents: number | null
          max_cars: number | null
          max_storage_mb: number | null
          name: string
          price_eur: number | null
          price_ron: number
          updated_at: string | null
        }
        Insert: {
          billing_interval?: string | null
          code: Database["public"]["Enums"]["subscription_plan_type"]
          created_at?: string | null
          features?: Json | null
          id?: string
          is_active?: boolean | null
          is_visible?: boolean | null
          max_agents?: number | null
          max_cars?: number | null
          max_storage_mb?: number | null
          name: string
          price_eur?: number | null
          price_ron: number
          updated_at?: string | null
        }
        Update: {
          billing_interval?: string | null
          code?: Database["public"]["Enums"]["subscription_plan_type"]
          created_at?: string | null
          features?: Json | null
          id?: string
          is_active?: boolean | null
          is_visible?: boolean | null
          max_agents?: number | null
          max_cars?: number | null
          max_storage_mb?: number | null
          name?: string
          price_eur?: number | null
          price_ron?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          activated_at: string | null
          billing_snapshot: Json | null
          billing_snapshot_at: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          created_at: string | null
          current_period_end: string
          current_period_start: string
          dealership_id: string
          id: string
          motiv: string | null
          plan_id: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          target_plan_code: string | null
          trial_ends_at: string | null
          updated_at: string | null
        }
        Insert: {
          activated_at?: string | null
          billing_snapshot?: Json | null
          billing_snapshot_at?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          created_at?: string | null
          current_period_end: string
          current_period_start?: string
          dealership_id: string
          id?: string
          motiv?: string | null
          plan_id: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          target_plan_code?: string | null
          trial_ends_at?: string | null
          updated_at?: string | null
        }
        Update: {
          activated_at?: string | null
          billing_snapshot?: Json | null
          billing_snapshot_at?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          created_at?: string | null
          current_period_end?: string
          current_period_start?: string
          dealership_id?: string
          id?: string
          motiv?: string | null
          plan_id?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          target_plan_code?: string | null
          trial_ends_at?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          attachments: Json
          category: string
          created_at: string
          created_by: string | null
          created_by_email: string
          created_by_name: string | null
          dealership_id: string
          id: string
          message: string
          resolved_at: string | null
          status: string
          subject: string
          updated_at: string
        }
        Insert: {
          attachments?: Json
          category: string
          created_at?: string
          created_by?: string | null
          created_by_email: string
          created_by_name?: string | null
          dealership_id: string
          id?: string
          message: string
          resolved_at?: string | null
          status?: string
          subject: string
          updated_at?: string
        }
        Update: {
          attachments?: Json
          category?: string
          created_at?: string
          created_by?: string | null
          created_by_email?: string
          created_by_name?: string | null
          dealership_id?: string
          id?: string
          message?: string
          resolved_at?: string | null
          status?: string
          subject?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      system_settings: {
        Row: {
          description: string | null
          key: string
          label: string | null
          updated_at: string | null
          updated_by: string | null
          value: Json
        }
        Insert: {
          description?: string | null
          key: string
          label?: string | null
          updated_at?: string | null
          updated_by?: string | null
          value?: Json
        }
        Update: {
          description?: string | null
          key?: string
          label?: string | null
          updated_at?: string | null
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      task_assignees: {
        Row: {
          created_at: string
          task_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_assignees_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_assignees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_assignees_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
        ]
      }
      task_attachments: {
        Row: {
          created_at: string | null
          dealership_id: string
          file_name: string
          file_size: number
          file_type: string
          id: string
          storage_path: string
          task_id: string
          uploaded_by: string
        }
        Insert: {
          created_at?: string | null
          dealership_id: string
          file_name: string
          file_size: number
          file_type: string
          id?: string
          storage_path: string
          task_id: string
          uploaded_by: string
        }
        Update: {
          created_at?: string | null
          dealership_id?: string
          file_name?: string
          file_size?: number
          file_type?: string
          id?: string
          storage_path?: string
          task_id?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_attachments_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_attachments_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_attachments_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_attachments_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
        ]
      }
      task_history: {
        Row: {
          action: string
          changed_by: string | null
          created_at: string | null
          dealership_id: string
          description: string | null
          field_name: string | null
          id: string
          new_value: string | null
          old_value: string | null
          task_id: string
        }
        Insert: {
          action: string
          changed_by?: string | null
          created_at?: string | null
          dealership_id: string
          description?: string | null
          field_name?: string | null
          id?: string
          new_value?: string | null
          old_value?: string | null
          task_id: string
        }
        Update: {
          action?: string
          changed_by?: string | null
          created_at?: string | null
          dealership_id?: string
          description?: string | null
          field_name?: string | null
          id?: string
          new_value?: string | null
          old_value?: string | null
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_history_changed_by_fkey"
            columns: ["changed_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "task_history_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_history_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_history_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_history_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_notes: {
        Row: {
          content: string
          created_at: string | null
          created_by: string
          dealership_id: string
          id: string
          task_id: string
          updated_at: string | null
        }
        Insert: {
          content: string
          created_at?: string | null
          created_by: string
          dealership_id: string
          id?: string
          task_id: string
          updated_at?: string | null
        }
        Update: {
          content?: string
          created_at?: string | null
          created_by?: string
          dealership_id?: string
          id?: string
          task_id?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "task_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "task_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_notes_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      task_templates: {
        Row: {
          created_at: string | null
          created_by: string
          dealership_id: string
          description: string | null
          id: string
          is_shared: boolean | null
          name: string
          priority: string | null
          recurrence_interval: number | null
          recurrence_type: string | null
          task_type: string | null
          title: string
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          created_by: string
          dealership_id: string
          description?: string | null
          id?: string
          is_shared?: boolean | null
          name: string
          priority?: string | null
          recurrence_interval?: number | null
          recurrence_type?: string | null
          task_type?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string
          dealership_id?: string
          description?: string | null
          id?: string
          is_shared?: boolean | null
          name?: string
          priority?: string | null
          recurrence_interval?: number | null
          recurrence_type?: string | null
          task_type?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "task_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_templates_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "task_templates_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_templates_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_templates_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          assigned_to: string | null
          completed_at: string | null
          created_at: string | null
          created_by: string
          dealership_id: string
          description: string | null
          due_date: string | null
          id: string
          is_recurring_instance: boolean | null
          linked_entity_id: string | null
          linked_entity_type: string | null
          parent_task_id: string | null
          priority: string | null
          recurrence_end_date: string | null
          recurrence_interval: number | null
          recurrence_type: string | null
          related_car_id: string | null
          related_customer_id: string | null
          related_sale_id: string | null
          status: string | null
          task_type: string | null
          title: string
          updated_at: string | null
        }
        Insert: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string | null
          created_by: string
          dealership_id: string
          description?: string | null
          due_date?: string | null
          id?: string
          is_recurring_instance?: boolean | null
          linked_entity_id?: string | null
          linked_entity_type?: string | null
          parent_task_id?: string | null
          priority?: string | null
          recurrence_end_date?: string | null
          recurrence_interval?: number | null
          recurrence_type?: string | null
          related_car_id?: string | null
          related_customer_id?: string | null
          related_sale_id?: string | null
          status?: string | null
          task_type?: string | null
          title: string
          updated_at?: string | null
        }
        Update: {
          assigned_to?: string | null
          completed_at?: string | null
          created_at?: string | null
          created_by?: string
          dealership_id?: string
          description?: string | null
          due_date?: string | null
          id?: string
          is_recurring_instance?: boolean | null
          linked_entity_id?: string | null
          linked_entity_type?: string | null
          parent_task_id?: string | null
          priority?: string | null
          recurrence_end_date?: string | null
          recurrence_interval?: number | null
          recurrence_type?: string | null
          related_car_id?: string | null
          related_customer_id?: string | null
          related_sale_id?: string | null
          status?: string | null
          task_type?: string | null
          title?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "tasks_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_parent_task_id_fkey"
            columns: ["parent_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_related_car_id_fkey"
            columns: ["related_car_id"]
            isOneToOne: false
            referencedRelation: "cars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_related_car_id_fkey"
            columns: ["related_car_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["car_id"]
          },
          {
            foreignKeyName: "tasks_related_customer_id_fkey"
            columns: ["related_customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_related_sale_id_fkey"
            columns: ["related_sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_related_sale_id_fkey"
            columns: ["related_sale_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["vanzare_id"]
          },
        ]
      }
      team_channel_members: {
        Row: {
          channel_id: string
          dealership_id: string
          joined_at: string
          last_read_message_id: string | null
          user_id: string
        }
        Insert: {
          channel_id: string
          dealership_id: string
          joined_at?: string
          last_read_message_id?: string | null
          user_id: string
        }
        Update: {
          channel_id?: string
          dealership_id?: string
          joined_at?: string
          last_read_message_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_last_read"
            columns: ["last_read_message_id"]
            isOneToOne: false
            referencedRelation: "team_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_channel_members_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "team_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_channel_members_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_channel_members_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_channel_members_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      team_channels: {
        Row: {
          created_at: string
          dealership_id: string
          id: string
          last_message_at: string | null
          last_message_preview: string | null
          name: string | null
          type: string
        }
        Insert: {
          created_at?: string
          dealership_id: string
          id?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          name?: string | null
          type: string
        }
        Update: {
          created_at?: string
          dealership_id?: string
          id?: string
          last_message_at?: string | null
          last_message_preview?: string | null
          name?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_channels_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_channels_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_channels_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      team_message_mentions: {
        Row: {
          dealership_id: string
          message_id: string
          user_id: string
        }
        Insert: {
          dealership_id: string
          message_id: string
          user_id: string
        }
        Update: {
          dealership_id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_message_mentions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_message_mentions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_message_mentions_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_message_mentions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "team_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      team_messages: {
        Row: {
          attachment_name: string | null
          attachment_size_bytes: number | null
          attachment_type: string | null
          attachment_url: string | null
          channel_id: string
          content: string
          created_at: string
          dealership_id: string
          deleted_at: string | null
          id: string
          idempotency_key: string | null
          reply_to_id: string | null
          sender_id: string | null
          updated_at: string | null
        }
        Insert: {
          attachment_name?: string | null
          attachment_size_bytes?: number | null
          attachment_type?: string | null
          attachment_url?: string | null
          channel_id: string
          content: string
          created_at?: string
          dealership_id: string
          deleted_at?: string | null
          id?: string
          idempotency_key?: string | null
          reply_to_id?: string | null
          sender_id?: string | null
          updated_at?: string | null
        }
        Update: {
          attachment_name?: string | null
          attachment_size_bytes?: number | null
          attachment_type?: string | null
          attachment_url?: string | null
          channel_id?: string
          content?: string
          created_at?: string
          dealership_id?: string
          deleted_at?: string | null
          id?: string
          idempotency_key?: string | null
          reply_to_id?: string | null
          sender_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "team_messages_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "team_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_messages_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_messages_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_messages_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_messages_reply_to_id_fkey"
            columns: ["reply_to_id"]
            isOneToOne: false
            referencedRelation: "team_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_messages_sender_profile_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_messages_sender_profile_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
        ]
      }
      test_drive_notes: {
        Row: {
          content: string
          contract_id: string | null
          created_at: string | null
          created_by: string | null
          dealership_id: string
          id: string
          note_type: string
          test_drive_id: string | null
          updated_at: string | null
        }
        Insert: {
          content: string
          contract_id?: string | null
          created_at?: string | null
          created_by?: string | null
          dealership_id: string
          id?: string
          note_type?: string
          test_drive_id?: string | null
          updated_at?: string | null
        }
        Update: {
          content?: string
          contract_id?: string | null
          created_at?: string | null
          created_by?: string | null
          dealership_id?: string
          id?: string
          note_type?: string
          test_drive_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "test_drive_notes_contract_id_fkey"
            columns: ["contract_id"]
            isOneToOne: false
            referencedRelation: "contracts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_drive_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_drive_notes_created_by_profiles_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "test_drive_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_drive_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_drive_notes_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_drive_notes_test_drive_id_fkey"
            columns: ["test_drive_id"]
            isOneToOne: false
            referencedRelation: "test_drives"
            referencedColumns: ["id"]
          },
        ]
      }
      test_drives: {
        Row: {
          assigned_agent_id: string | null
          car_id: string | null
          created_at: string
          created_by: string | null
          customer_id: string
          dealership_id: string
          fuel_level_end: string | null
          fuel_level_start: string | null
          id: string
          status: string
          test_drive_checklist: Json | null
          test_drive_date: string | null
          test_drive_duration: number | null
          test_drive_interested: boolean | null
          test_drive_km_end: number | null
          test_drive_km_start: number | null
          test_drive_route: string | null
          updated_at: string
        }
        Insert: {
          assigned_agent_id?: string | null
          car_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id: string
          dealership_id: string
          fuel_level_end?: string | null
          fuel_level_start?: string | null
          id?: string
          status?: string
          test_drive_checklist?: Json | null
          test_drive_date?: string | null
          test_drive_duration?: number | null
          test_drive_interested?: boolean | null
          test_drive_km_end?: number | null
          test_drive_km_start?: number | null
          test_drive_route?: string | null
          updated_at?: string
        }
        Update: {
          assigned_agent_id?: string | null
          car_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string
          dealership_id?: string
          fuel_level_end?: string | null
          fuel_level_start?: string | null
          id?: string
          status?: string
          test_drive_checklist?: Json | null
          test_drive_date?: string | null
          test_drive_duration?: number | null
          test_drive_interested?: boolean | null
          test_drive_km_end?: number | null
          test_drive_km_start?: number | null
          test_drive_route?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_drives_assigned_agent_id_profiles_fkey"
            columns: ["assigned_agent_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_drives_assigned_agent_id_profiles_fkey"
            columns: ["assigned_agent_id"]
            isOneToOne: false
            referencedRelation: "user_task_workload"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "test_drives_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "cars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_drives_car_id_fkey"
            columns: ["car_id"]
            isOneToOne: false
            referencedRelation: "v_alerte_itp_rca"
            referencedColumns: ["car_id"]
          },
          {
            foreignKeyName: "test_drives_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_drives_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_drives_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_drives_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      customer_pipeline_summary: {
        Row: {
          contacted_last_week: number | null
          customer_count: number | null
          dealership_id: string | null
          lead_status: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customers_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      saas_dealers_overview: {
        Row: {
          city: string | null
          company_name: string | null
          cui: string | null
          current_period_end: string | null
          email: string | null
          has_pending_approval: boolean | null
          id: string | null
          is_expired: boolean | null
          plan_name: string | null
          registered_at: string | null
          subscription_status: string | null
          total_cars: number | null
          total_users: number | null
          trial_ends_at: string | null
        }
        Relationships: []
      }
      saas_pending_approvals: {
        Row: {
          company_name: string | null
          days_pending: number | null
          id: string | null
          pending_settings_change: Json | null
          settings_change_requested_at: string | null
        }
        Insert: {
          company_name?: string | null
          days_pending?: never
          id?: string | null
          pending_settings_change?: Json | null
          settings_change_requested_at?: string | null
        }
        Update: {
          company_name?: string | null
          days_pending?: never
          id?: string | null
          pending_settings_change?: Json | null
          settings_change_requested_at?: string | null
        }
        Relationships: []
      }
      spv_connection_status: {
        Row: {
          anaf_conectat_la: string | null
          anaf_token_type: string | null
          anaf_verificare_mesaj: string | null
          anaf_verificare_ok: boolean | null
          anaf_verificat_la: string | null
          are_client_id: boolean | null
          are_client_secret: boolean | null
          are_refresh_token: boolean | null
          are_token: boolean | null
          dealership_id: string | null
          spv_test_mode: boolean | null
          spv_token_expires_at: string | null
          spv_token_saved_at: string | null
        }
        Relationships: [
          {
            foreignKeyName: "dealership_settings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_settings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "dealership_settings_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: true
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      user_task_workload: {
        Row: {
          completed_tasks: number | null
          dealership_id: string | null
          full_name: string | null
          high_priority_tasks: number | null
          overdue_tasks: number | null
          pending_tasks: number | null
          user_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
      v_alerte_itp_rca: {
        Row: {
          car_id: string | null
          client_nume: string | null
          data_expirare: string | null
          data_vanzare: string | null
          dealership_id: string | null
          destinatar_id: string | null
          id: string | null
          la_client: boolean | null
          make: string | null
          model: string | null
          stare: string | null
          status: string | null
          stock_number: string | null
          tip: string | null
          vanzare_id: string | null
          vin: string | null
          year: number | null
          zile_ramase: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cars_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "dealerships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cars_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_dealers_overview"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cars_dealership_id_fkey"
            columns: ["dealership_id"]
            isOneToOne: false
            referencedRelation: "saas_pending_approvals"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _assert_customer_belongs_to_dealership: {
        Args: { p_customer_id: string; p_dealership_id: string }
        Returns: undefined
      }
      _assert_test_drive_belongs_to_dealership: {
        Args: { p_dealership_id: string; p_test_drive_id: string }
        Returns: undefined
      }
      _atribuie_numar_din_serie: {
        Args: { p_issue_date: string; p_series_id: string }
        Returns: string
      }
      _compune_factura_abonament: {
        Args: {
          p_perioada_end?: string
          p_perioada_start?: string
          p_subscription_id: string
        }
        Returns: Json
      }
      _emite_factura_abonament: {
        Args: {
          p_creator?: string
          p_hosted_url?: string
          p_perioada_end?: string
          p_perioada_start?: string
          p_stripe_invoice_id?: string
          p_subscription_id: string
        }
        Returns: Json
      }
      _eticheta_de_pe_factura: {
        Args: { p_brut: string; p_fel: string }
        Returns: string
      }
      _facturile_de_abonament_ale_firmei: {
        Args: never
        Returns: {
          anaf_error_message: string | null
          anaf_index_incarcare: string | null
          anaf_status: string
          anaf_upload_time: string | null
          created_at: string
          created_by: string | null
          currency: string
          customer_address: string | null
          customer_city: string | null
          customer_cnp: string | null
          customer_county: string | null
          customer_cui: string | null
          customer_email: string | null
          customer_id: string | null
          customer_name: string
          customer_phone: string | null
          dealership_id: string
          deleted_at: string | null
          due_date: string | null
          exchange_rate_used: number | null
          id: string
          invoice_number: string
          invoice_type: string
          issue_date: string
          notes: string | null
          original_invoice_id: string | null
          paid_at: string | null
          payment_method: string | null
          payment_terms: string | null
          regim_marja: boolean
          sale_id: string | null
          series_id: string | null
          service_order_id: string | null
          service_period_end: string | null
          service_period_start: string | null
          storno_reason: string | null
          stripe_hosted_invoice_url: string | null
          stripe_invoice_id: string | null
          subscription_id: string | null
          supplier_address: string | null
          supplier_bank: string | null
          supplier_bank_accounts: Json | null
          supplier_capital_social: number | null
          supplier_city: string | null
          supplier_county: string | null
          supplier_cui: string
          supplier_email: string | null
          supplier_iban: string | null
          supplier_logo_url: string | null
          supplier_name: string
          supplier_phone: string | null
          supplier_reg_com: string | null
          total_with_vat: number
          total_without_vat: number
          updated_at: string
          vat_total: number
          xml_storage_path: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "invoices"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      _identitatea_firmei_pe_fisa: {
        Args: { p_dealership_id: string }
        Returns: undefined
      }
      _is_founder: { Args: { uid: string }; Returns: boolean }
      _masa_intra_in_arhiva: { Args: { p_masa: string }; Returns: boolean }
      _numar_de_anexa: {
        Args: {
          p_dealership_id: string
          p_document_type: string
          p_exclude_id: string
          p_parent_id: string
        }
        Returns: string
      }
      _sales_allow_status_bypass: { Args: never; Returns: undefined }
      _unde_e_firma: { Args: { p_masa: string }; Returns: string }
      _update_chip_frozen_text: {
        Args: { p_body: Json; p_field_changes: Json }
        Returns: Json
      }
      _validate_pipeline_stage_transition: {
        Args: {
          p_car_id: string
          p_customer_id: string
          p_deal_id: string
          p_dealership_id: string
          p_new_stage: string
          p_old_stage: string
        }
        Returns: undefined
      }
      _validate_sale_status_transition: {
        Args: {
          p_from: string
          p_has_signed_contract: boolean
          p_reason: string
          p_role: Database["public"]["Enums"]["app_role"]
          p_to: string
        }
        Returns: boolean
      }
      _validate_service_status_transition: {
        Args: { p_new: string; p_old: string }
        Returns: boolean
      }
      _validate_test_drive_status_transition: {
        Args: { p_current_status: string; p_new_status: string }
        Returns: undefined
      }
      abonamentul_da_acces: {
        Args: { p_acum?: string; p_period_end: string; p_status: string }
        Returns: boolean
      }
      accesul_se_inchide_la: {
        Args: { p_period_end: string; p_status: string }
        Returns: string
      }
      acorda_plan: {
        Args: {
          p_motiv: string
          p_pana_la: string
          p_plan_code: string
          p_user_id: string
        }
        Returns: Json
      }
      actualizeaza_numaratoarea_inactivitatii: {
        Args: never
        Returns: {
          oprite: number
          pornite: number
        }[]
      }
      add_test_drive_note: {
        Args: {
          p_content: string
          p_note_type?: string
          p_test_drive_id: string
        }
        Returns: Json
      }
      admin_activate_subscription: {
        Args: {
          p_duration_days?: number
          p_motiv?: string
          p_plan_code: string
          p_user_id: string
        }
        Returns: Json
      }
      admin_alerts_detail: { Args: { p_category: string }; Returns: Json }
      admin_cati_primesc_anuntul: {
        Args: { p_dealership_id?: string }
        Returns: number
      }
      admin_change_plan: {
        Args: { p_dealership_id: string; p_plan_code: string }
        Returns: Json
      }
      admin_dashboard_stats: { Args: never; Returns: Json }
      admin_deactivate_subscription: {
        Args: { p_dealership_id: string }
        Returns: Json
      }
      admin_dealer_detail: { Args: { p_dealer_id: string }; Returns: Json }
      admin_extend_subscription: {
        Args: { p_days?: number; p_dealership_id: string; p_end_date?: string }
        Returns: Json
      }
      admin_factura_abonament: { Args: { p_invoice_id: string }; Returns: Json }
      admin_facturile_abonamentelor: {
        Args: never
        Returns: {
          anaf_status: string
          baza_ron: number
          cota_tva: number
          dealer: string
          emisa_la: string
          invoice_id: string
          invoice_number: string
          link_de_plata: string
          perioada_end: string
          perioada_start: string
          plan: string
          platita: boolean
          problema: string
          problema_fel: string
          scadenta: string
          subscription_id: string
          total_ron: number
          tva_ron: number
        }[]
      }
      admin_genereaza_factura_abonament: {
        Args: {
          p_baza?: number
          p_de_la?: string
          p_pana_la?: string
          p_subscription_id: string
          p_tva?: number
        }
        Returns: Json
      }
      admin_leaduri_fara_plata: {
        Args: never
        Returns: {
          cui: string
          dealer_pana_la: string
          email: string
          email_confirmat: boolean
          fel: string
          firma: string
          inregistrat_la: string
          nume: string
          plan_ales: string
          prenume: string
          telefon: string
          ultima_vizita: string
          user_id: string
        }[]
      }
      admin_member_detail: { Args: { p_user_id: string }; Returns: Json }
      admin_previzualizeaza_factura_abonament: {
        Args: {
          p_baza?: number
          p_de_la?: string
          p_pana_la?: string
          p_subscription_id: string
          p_tva?: number
        }
        Returns: Json
      }
      admin_recent_activity: {
        Args: { p_filter?: string; p_limit?: number }
        Returns: Json
      }
      admin_schimba_calea_platii: {
        Args: { p_dealership_id: string; p_motiv: string }
        Returns: Json
      }
      admin_search: { Args: { p_query: string }; Returns: Json }
      admin_set_support_status: {
        Args: { p_status: string; p_ticket_id: string }
        Returns: undefined
      }
      admin_trimite_anunt: {
        Args: {
          p_dealership_id?: string
          p_link?: string
          p_mesaj: string
          p_titlu: string
        }
        Returns: number
      }
      agentii_activi: { Args: { p_dealership_id: string }; Returns: number }
      agentul_vanzarii: { Args: { p_sale_id: string }; Returns: string }
      antetul_legal_lipsa: {
        Args: { p_dealership_id: string }
        Returns: string[]
      }
      apply_contract_sync: {
        Args: {
          p_contract_ids: string[]
          p_field_changes: Json
          p_sale_id: string
          p_sale_price?: number
        }
        Returns: Json
      }
      apply_sold_car_cascade: {
        Args: {
          p_car_id: string
          p_customer_id: string
          p_dealership_id: string
        }
        Returns: Json
      }
      are_numar_fiscal: { Args: { p_numar: string }; Returns: boolean }
      arhiva_mea: { Args: never; Returns: Json }
      arhive_de_sters: {
        Args: never
        Returns: {
          de_ce: string
          dealership_id: string
          denumire: string
          id: string
          parti: Json
        }[]
      }
      award_leaderboard_achievement: { Args: never; Returns: undefined }
      bulk_update_task_assignees: {
        Args: { p_assignee_ids: string[]; p_task_ids: string[] }
        Returns: undefined
      }
      caile_de_scos: { Args: { p_cai: string[] }; Returns: Json }
      can_manage_users: { Args: { _user_id: string }; Returns: boolean }
      cancel_signed_contract: {
        Args: {
          p_choices: Json
          p_contract_id: string
          p_reason: string
          p_target_status: string
        }
        Returns: Json
      }
      cancel_test_drive: {
        Args: { p_reason?: string; p_test_drive_id: string }
        Returns: Json
      }
      ce_date_are_firma: {
        Args: { p_dealership_id: string }
        Returns: {
          legatura: string
          masa: string
          randuri: number
        }[]
      }
      ce_date_intra_in_arhiva: {
        Args: { p_dealership_id: string }
        Returns: {
          legatura: string
          masa: string
          randuri: number
        }[]
      }
      ce_fisiere_are_firma: {
        Args: { p_dealership_id: string }
        Returns: {
          cale: string
          depozit: string
          marime: number
        }[]
      }
      ce_fisiere_intra_in_arhiva: {
        Args: { p_dealership_id: string }
        Returns: {
          cale: string
          depozit: string
          marime: number
        }[]
      }
      ce_lipseste_ca_sa_emiti_factura: {
        Args: { p_invoice_id: string }
        Returns: string
      }
      ceasurile_de_noapte: {
        Args: never
        Returns: {
          esecuri: number
          orar: string
          pornita: boolean
          tacere_ore: number
          treaba: string
          ultima_rulare: string
          ultima_stare: string
          verdict: string
        }[]
      }
      cererea_gdpr_ce_ar_pleca: {
        Args: { p_customer_id: string }
        Returns: {
          cate: number
          felie: string
          hotarare: string
          masa: string
          temei: string
        }[]
      }
      change_sale_status: {
        Args: {
          p_acknowledge_anaf_mismatch?: boolean
          p_expected_version?: number
          p_reason?: string
          p_reason_detail?: string
          p_sale_id: string
          p_target_status: string
        }
        Returns: Json
      }
      change_service_status: {
        Args: { p_id: string; p_status: string }
        Returns: {
          car_id: string
          client_request: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          currency: string
          dealership_id: string
          estimated_completion: string | null
          exchange_rate: number | null
          id: string
          km_at_reception: number | null
          labor_total: number
          mechanic_id: string | null
          mechanic_text: string | null
          order_number: string
          parts_total: number
          priority: string
          reception_date: string
          status: string
          title: string | null
          total_amount: number
          updated_at: string
          warranty_until: string | null
        }
        SetofOptions: {
          from: "*"
          to: "service_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      check_and_update_streak: { Args: { p_agent_id: string }; Returns: Json }
      check_rate_limit: {
        Args: {
          p_key: string
          p_max_requests?: number
          p_window_seconds?: number
        }
        Returns: boolean
      }
      check_td_overlap: {
        Args: {
          p_car_id: string
          p_date: string
          p_duration_minutes: number
          p_exclude_td_id?: string
        }
        Returns: boolean
      }
      cine_are_nevoie_de_arhiva: {
        Args: never
        Returns: {
          ciclu_din: string
          cui: string
          dealership_id: string
          denumire: string
          owner_email: string
          owner_user_id: string
          reluare: boolean
          zile: number
        }[]
      }
      cine_se_sterge_azi: {
        Args: never
        Returns: {
          arhiva: Json
          arhiva_id: string
          ciclu_din: string
          cui: string
          dealership_id: string
          denumire: string
          opreliste: string[]
          owner_email: string
          owner_user_id: string
          poate: boolean
          zile: number
        }[]
      }
      claim_template_upload: {
        Args: { p_id: string }
        Returns: {
          created_at: string
          dealership_id: string
          document_type: string
          file_size: number | null
          id: string
          is_modification_request: boolean
          mime_type: string | null
          modification_notes: string | null
          notes: string | null
          notified_at: string | null
          original_filename: string | null
          processed_at: string | null
          processed_by: string | null
          resulting_template_id: string | null
          status: string
          storage_path: string | null
          target_template_id: string | null
          updated_at: string
          uploaded_at: string
          uploaded_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "dealership_template_uploads"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_assigned_task: {
        Args: { p_status?: string; p_task_id: string }
        Returns: undefined
      }
      complete_test_drive: {
        Args: {
          p_customer_feedback?: string
          p_test_drive_id: string
          p_test_drive_interested?: boolean
          p_test_drive_km_end?: number
        }
        Returns: Json
      }
      conturile_firmei: {
        Args: { p_dealership_id: string }
        Returns: {
          email: string
          ramane: boolean
          rol: string
          user_id: string
        }[]
      }
      cota_tva_standard: { Args: never; Returns: number }
      cotele_tva_legale: { Args: never; Returns: { cota: number }[] }
      create_or_replace_test_drive: {
        Args: {
          p_assigned_agent_id?: string
          p_car_id: string
          p_customer_feedback?: string
          p_customer_id: string
          p_force_replace?: boolean
          p_notes?: string
          p_test_drive_date?: string
          p_test_drive_duration?: number
          p_test_drive_km_start?: number
          p_test_drive_route?: string
        }
        Returns: Json
      }
      create_service_order_atomic: {
        Args: {
          p_created_by?: string
          p_dealership_id?: string
          p_items?: Json
          p_order: Json
          p_parts?: Json
        }
        Returns: {
          car_id: string
          client_request: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          currency: string
          dealership_id: string
          estimated_completion: string | null
          exchange_rate: number | null
          id: string
          km_at_reception: number | null
          labor_total: number
          mechanic_id: string | null
          mechanic_text: string | null
          order_number: string
          parts_total: number
          priority: string
          reception_date: string
          status: string
          title: string | null
          total_amount: number
          updated_at: string
          warranty_until: string | null
        }
        SetofOptions: {
          from: "*"
          to: "service_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_storno_invoice: {
        Args: {
          p_issue_date: string
          p_notes?: string
          p_original_invoice_id: string
          p_storno_reason: string
        }
        Returns: string
      }
      create_task_with_assignees: {
        Args: { assignee_ids: string[]; task_payload: Json }
        Returns: string
      }
      cui_cifre: { Args: { p_cui: string }; Returns: string }
      cui_ii_scriem_azi: {
        Args: never
        Returns: {
          ciclu_din: string
          clienti: number
          contracte: number
          dealership_id: string
          email_patron: string
          facturi: number
          masini: number
          nume_firma: string
          nume_patron: string
          plan_code: string
          sarite: number[]
          zile_inactiv: number
          ziua: number
        }[]
      }
      curata_dupa_registru: { Args: { p_in_gol?: boolean }; Returns: Json }
      de_ce_ramane_documentul: {
        Args: { p_contract_id: string }
        Returns: Json
      }
      dealership_has_feature: {
        Args: { p_dealership_id: string; p_feature_code: string }
        Returns: boolean
      }
      delete_car_cascade: { Args: { p_car_id: string }; Returns: Json }
      delete_contract_with_cascade: {
        Args: { p_contract_id: string }
        Returns: Json
      }
      delete_customer_cascade: {
        Args: { p_customer_id: string }
        Returns: Json
      }
      delete_invoice_cascade: { Args: { p_invoice_id: string }; Returns: Json }
      delete_sale_cascade: { Args: { p_sale_id: string }; Returns: Json }
      delete_service_order_cascade: { Args: { p_id: string }; Returns: Json }
      delete_team_message: {
        Args: { p_message_id: string }
        Returns: undefined
      }
      delete_test_drive_cascade: {
        Args: { p_test_drive_id: string }
        Returns: Json
      }
      descrierea_masinii_pe_factura: {
        Args: { p_car_id: string }
        Returns: string
      }
      destinatarii_anuntului: {
        Args: { p_dealership_id?: string }
        Returns: {
          dealership_id: string
          user_id: string
        }[]
      }
      dismiss_notifications: { Args: { p_ids: string[] }; Returns: number }
      e_proba_data_de_noi: {
        Args: { p_motiv: string; p_period_end: string; p_status: string }
        Returns: boolean
      }
      edit_team_message: {
        Args: { p_content: string; p_message_id: string }
        Returns: undefined
      }
      emite_factura: {
        Args: {
          p_exchange_rate?: number
          p_invoice_id: string
          p_series_id?: string
        }
        Returns: string
      }
      enumerarea_e_completa: {
        Args: never
        Returns: {
          masa: string
          trimite_spre: string
        }[]
      }
      expira_abonamentele_fara_acces: { Args: never; Returns: Json }
      expire_car_reservations: { Args: never; Returns: number }
      expire_trials_to_target_plan: { Args: never; Returns: undefined }
      factura_de_abonament_din_semnal_stripe: {
        Args: {
          p_hosted_url?: string
          p_perioada_end?: string
          p_perioada_start?: string
          p_platit_la?: string
          p_stripe_invoice_id: string
          p_user_id: string
        }
        Returns: Json
      }
      factura_mea_de_abonament: {
        Args: { p_invoice_id: string }
        Returns: Json
      }
      facturile_mele_de_abonament: {
        Args: never
        Returns: {
          emisa_la: string
          invoice_id: string
          link_de_plata: string
          numar: string
          platita: boolean
          scadenta: string
          storno_pentru: string
          tip: string
          total_ron: number
        }[]
      }
      fereastra_de_gratie: { Args: never; Returns: string }
      find_duplicate_customers: {
        Args: {
          p_cnp?: string
          p_company_name?: string
          p_cui?: string
          p_customer_type: string
          p_dealership_id: string
          p_email?: string
          p_exclude_id?: string
          p_first_name?: string
          p_last_name?: string
          p_phone?: string
          p_representative_cnp?: string
        }
        Returns: {
          cnp: string
          company_name: string
          cui: string
          customer_type: string
          email: string
          first_name: string
          id: string
          last_name: string
          match_reasons: string[]
          match_score: number
          phone: string
        }[]
      }
      firma_are_ceva_de_pierdut: {
        Args: { p_dealership_id: string }
        Returns: boolean
      }
      firma_are_deja_cont: {
        Args: { p_cui: string; p_user_id?: string }
        Returns: boolean
      }
      firme_fara_patron: {
        Args: never
        Returns: {
          dealership_id: string
          nume_firma: string
          zile_inactiv: number
        }[]
      }
      fisierele_sarcinilor: { Args: { p_ids: string[] }; Returns: Json }
      get_active_test_drive_for_car: {
        Args: { p_car_id: string; p_dealership_id: string }
        Returns: {
          agent_full_name: string
          assigned_agent_id: string
          car_id: string
          customer_company_name: string
          customer_first_name: string
          customer_id: string
          customer_last_name: string
          customer_type: string
          id: string
          status: string
          test_drive_date: string
        }[]
      }
      get_activity_counts: { Args: { p_customer_id: string }; Returns: Json }
      get_agent_targets: {
        Args: {
          p_agent_id: string
          p_dealership_id: string
          p_period_end: string
          p_period_start: string
        }
        Returns: Json
      }
      get_car_activity_counts: { Args: { p_car_id: string }; Returns: Json }
      get_car_delete_blockers: { Args: { p_car_id: string }; Returns: Json }
      get_car_delete_impact: { Args: { p_car_id: string }; Returns: Json }
      get_contract_sync_impact: {
        Args: { p_field_changes: Json; p_sale_id: string }
        Returns: Json
      }
      get_current_targets: {
        Args: {
          p_dealership_id: string
          p_period_end: string
          p_period_start: string
        }
        Returns: Json
      }
      get_customer_delete_blockers: {
        Args: { p_customer_id: string }
        Returns: Json
      }
      get_customer_delete_impact: {
        Args: { p_customer_id: string }
        Returns: Json
      }
      get_delivered_deals_count: {
        Args: { p_customer_id: string }
        Returns: number
      }
      get_invoice_delete_blockers: {
        Args: { p_invoice_id: string }
        Returns: Json
      }
      get_invoice_delete_impact: {
        Args: { p_invoice_id: string }
        Returns: Json
      }
      get_invoice_kpis: {
        Args: {
          p_dealership_id: string
          p_exchange_rate?: number
          p_period_end: string
          p_period_start: string
        }
        Returns: Json
      }
      get_lead_delete_blockers: { Args: { p_deal_id: string }; Returns: Json }
      get_lead_delete_impact: { Args: { p_deal_id: string }; Returns: Json }
      get_monthly_sales: {
        Args: { p_dealership_id: string }
        Returns: {
          month_label: string
          total_revenue: number
          total_sales: number
        }[]
      }
      get_my_channels: {
        Args: { p_dealership_id: string }
        Returns: {
          created_at: string
          id: string
          last_message_at: string
          last_message_preview: string
          member_ids: string[]
          name: string
          type: string
          unread_count: number
        }[]
      }
      get_my_dealership_id: { Args: never; Returns: string }
      get_my_login_history: {
        Args: never
        Returns: {
          action: string
          created_at: string
          id: string
          ip_address: string
          provider: string
        }[]
      }
      get_my_sessions: {
        Args: never
        Returns: {
          aal: string
          created_at: string
          ip: string
          is_current: boolean
          session_id: string
          updated_at: string
          user_agent: string
        }[]
      }
      get_next_invoice_number: {
        Args: { p_series_id: string }
        Returns: string
      }
      get_or_create_private_channel: {
        Args: { p_dealership_id: string; p_other_user_id: string }
        Returns: string
      }
      get_overdue_tasks: {
        Args: { p_dealership_id: string }
        Returns: {
          assigned_to_name: string
          days_overdue: number
          description: string
          task_id: string
          title: string
        }[]
      }
      get_sale_activity_counts: { Args: { p_sale_id: string }; Returns: Json }
      get_sale_delete_blockers: { Args: { p_sale_id: string }; Returns: Json }
      get_sale_delete_impact: { Args: { p_sale_id: string }; Returns: Json }
      get_service_order_delete_blockers: {
        Args: { p_service_order_id: string }
        Returns: Json
      }
      get_service_order_delete_impact: { Args: { p_id: string }; Returns: Json }
      get_service_stats: {
        Args: { p_dealership_id: string }
        Returns: {
          active_orders: number
          avg_order_value: number
          completed_orders: number
          total_orders: number
          total_revenue: number
        }[]
      }
      get_shared_car: { Args: { p_token: string }; Returns: Json }
      get_shared_comparison: { Args: { p_token: string }; Returns: Json }
      get_signed_contract_revert_impact: {
        Args: { p_contract_id: string }
        Returns: Json
      }
      get_stale_inventory: {
        Args: { p_days?: number; p_dealership_id: string }
        Returns: {
          car_id: string
          days_in_stock: number
          list_price: number
          make: string
          model: string
          stock_number: string
        }[]
      }
      get_stock_status_counts: {
        Args: { p_dealership_id: string }
        Returns: {
          count: number
          status: string
        }[]
      }
      get_test_drive_kpis: {
        Args: { p_dealership_id: string }
        Returns: {
          cancelled: number
          completed: number
          in_progress: number
          no_show: number
          scheduled: number
          total: number
        }[]
      }
      get_top_brands_sold: {
        Args: { p_dealership_id: string }
        Returns: {
          brand: string
          sold_count: number
        }[]
      }
      get_unread_counts: {
        Args: { p_dealership_id: string }
        Returns: {
          channel_id: string
          unread_count: number
        }[]
      }
      get_user_dealership_id: { Args: { _user_id: string }; Returns: string }
      get_user_role: {
        Args: { p_user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      grant_saas_admin: { Args: { p_email: string }; Returns: string }
      has_role: {
        Args: {
          p_role: Database["public"]["Enums"]["app_role"]
          p_user_id: string
        }
        Returns: boolean
      }
      immutable_unaccent: { Args: { "": string }; Returns: string }
      init_dealership_channels: {
        Args: { p_dealership_id: string }
        Returns: undefined
      }
      is_channel_member: { Args: { p_channel_id: string }; Returns: boolean }
      is_dealership_owner: { Args: { _user_id?: string }; Returns: boolean }
      is_owner_or_admin: { Args: never; Returns: boolean }
      is_saas_admin: { Args: { _user_id: string }; Returns: boolean }
      itp_stare: {
        Args: { c: Database["public"]["Tables"]["cars"]["Row"] }
        Returns: string
      }
      list_saas_admins: {
        Args: never
        Returns: {
          created_at: string
          email: string
          full_name: string
          is_founder: boolean
          user_id: string
        }[]
      }
      locurile_mele: {
        Args: never
        Returns: {
          de_ce: string
          folosite: number
          maxim: number
          planul: string
        }[]
      }
      log_activity: {
        Args: {
          p_action_type: string
          p_car_id?: string
          p_customer_id?: string
          p_description?: string
          p_entity_id?: string
          p_entity_type: string
          p_metadata?: Json
        }
        Returns: string
      }
      mai_incape_un_agent: {
        Args: { p_dealership_id: string }
        Returns: string
      }
      mark_channel_read: {
        Args: { p_channel_id: string; p_last_message_id: string }
        Returns: undefined
      }
      mark_notifications_read: { Args: { p_ids: string[] }; Returns: number }
      mark_template_upload_processed: {
        Args: { p_id: string; p_notes?: string; p_template_id?: string }
        Returns: {
          created_at: string
          dealership_id: string
          document_type: string
          file_size: number | null
          id: string
          is_modification_request: boolean
          mime_type: string | null
          modification_notes: string | null
          notes: string | null
          notified_at: string | null
          original_filename: string | null
          processed_at: string | null
          processed_by: string | null
          resulting_template_id: string | null
          status: string
          storage_path: string | null
          target_template_id: string | null
          updated_at: string
          uploaded_at: string
          uploaded_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "dealership_template_uploads"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      masini_cu_vanzare_activa: {
        Args: never
        Returns: {
          car_id: string
          stare: string
        }[]
      }
      merge_contract_template: {
        Args: { p_dealership_id: string; p_merge_data: Json }
        Returns: undefined
      }
      mesajele_ridicate_de_baza: {
        Args: never
        Returns: {
          functie: string
          mesaj: string
        }[]
      }
      mese_neclasificate_pentru_arhiva: {
        Args: never
        Returns: {
          masa: string
        }[]
      }
      next_stock_number: { Args: { p_dealership_id: string }; Returns: string }
      no_show_test_drive: { Args: { p_test_drive_id: string }; Returns: Json }
      normalize_phone: { Args: { p: string }; Returns: string }
      noteaza_mesajul_de_inactivitate: {
        Args: {
          p_catre: string
          p_ciclu_din: string
          p_dealership_id: string
          p_resend_id?: string
          p_sarite?: number[]
          p_ziua: number
        }
        Returns: undefined
      }
      numar_cu_zerouri: {
        Args: { p_latime: number; p_numar: number }
        Returns: string
      }
      numerotarea_e_curata: {
        Args: never
        Returns: {
          functia: string
          linia: string
        }[]
      }
      paznicii_fara_tura: {
        Args: never
        Returns: {
          fel: string
          functie: string
          motiv: string
        }[]
      }
      pipeline_update_deal: {
        Args: {
          p_deal_id: string
          p_expected_updated_at?: string
          p_new_stage?: string
          p_patch?: Json
        }
        Returns: {
          assigned_to: string
          car_id: string
          closed_date: string
          customer_id: string
          deal_name: string
          expected_price: number
          follow_up_date: string
          id: string
          loss_reason: string
          notes: string
          prev_stage: string
          priority: string
          probability_percentage: number
          source: string
          stage: string
          stage_changed_at: string
          updated_at: string
        }[]
      }
      plafoanele_firmei: {
        Args: { p_dealership_id: string }
        Returns: {
          max_agenti: number
          max_masini: number
          planul: string
        }[]
      }
      pleaca_toata_firma: { Args: never; Returns: boolean }
      pot_lua_arhiva: { Args: { p_cale: string }; Returns: boolean }
      promote_waitlist: {
        Args: { p_waitlist_entry_id: string }
        Returns: undefined
      }
      provision_self_serve_dealership: {
        Args: {
          p_company_name?: string
          p_cui?: string
          p_email: string
          p_firma?: Json
          p_plan: string
          p_user_id: string
        }
        Returns: string
      }
      randurile_firmei: {
        Args: {
          p_cate?: number
          p_de_la?: number
          p_dealership_id: string
          p_masa: string
        }
        Returns: Json
      }
      rca_stare: {
        Args: { c: Database["public"]["Tables"]["cars"]["Row"] }
        Returns: string
      }
      reconcile_dealership_active_status: { Args: never; Returns: undefined }
      record_login_event: {
        Args: { p_user_agent?: string }
        Returns: undefined
      }
      regimul_de_tva_al_facturii: {
        Args: { p_car_id?: string; p_dealership_id: string }
        Returns: {
          cota: number
          fel: string
          mentiune: string
          regim_marja: boolean
        }[]
      }
      registrul_migrarilor: {
        Args: never
        Returns: {
          name: string
          version: string
        }[]
      }
      registrul_pastrarii_e_complet: {
        Args: never
        Returns: {
          ce_e_in_neregula: string
          masa: string
        }[]
      }
      reject_template_upload: {
        Args: { p_id: string; p_notes: string }
        Returns: {
          created_at: string
          dealership_id: string
          document_type: string
          file_size: number | null
          id: string
          is_modification_request: boolean
          mime_type: string | null
          modification_notes: string | null
          notes: string | null
          notified_at: string | null
          original_filename: string | null
          processed_at: string | null
          processed_by: string | null
          resulting_template_id: string | null
          status: string
          storage_path: string | null
          target_template_id: string | null
          updated_at: string
          uploaded_at: string
          uploaded_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "dealership_template_uploads"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reschedule_test_drive: {
        Args: {
          p_test_drive_date: string
          p_test_drive_duration?: number
          p_test_drive_id: string
          p_test_drive_route?: string
        }
        Returns: Json
      }
      reserve_car:
        | {
            Args: {
              p_car_id: string
              p_customer_id?: string
              p_deposit_amount?: number
              p_reservation_type?: string
            }
            Returns: undefined
          }
        | {
            Args: {
              p_car_id: string
              p_customer_id?: string
              p_deposit_amount?: number
              p_notes?: string
              p_reservation_type?: string
            }
            Returns: undefined
          }
        | {
            Args: {
              p_car_id: string
              p_customer_id?: string
              p_reserved_by?: string
            }
            Returns: undefined
          }
      revert_contract_to_draft: {
        Args: { p_contract_id: string }
        Returns: Json
      }
      revert_sold_car_cascade: {
        Args: { p_car_id: string; p_dealership_id: string }
        Returns: Json
      }
      revoke_my_session: {
        Args: { target_session_id: string }
        Returns: undefined
      }
      revoke_saas_admin: { Args: { p_user_id: string }; Returns: undefined }
      save_gamification_objectives: {
        Args: {
          p_dealership_id: string
          p_leaderboard_visible: boolean
          p_period: string
          p_targets?: Json
        }
        Returns: undefined
      }
      schedule_test_drive: {
        Args: {
          p_car_id: string
          p_customer_feedback?: string
          p_customer_id: string
          p_notes?: string
          p_test_drive_date: string
        }
        Returns: Json
      }
      schelaria_e_curata: {
        Args: never
        Returns: {
          ce_e_in_neregula: string
          masa: string
        }[]
      }
      search_test_drives: {
        Args: {
          p_accord?: string
          p_agent_ids?: string[]
          p_customer_id?: string
          p_date_from?: string
          p_date_to?: string
          p_dealership_id: string
          p_limit?: number
          p_offset?: number
          p_search?: string
          p_statuses?: string[]
        }
        Returns: {
          agent_first_name: string
          agent_full_name: string
          agent_last_name: string
          assigned_agent_id: string
          car_id: string
          car_make: string
          car_model: string
          car_stock_number: string
          car_year: number
          contract_number: string
          created_at: string
          created_by: string
          customer_company_name: string
          customer_email: string
          customer_first_name: string
          customer_id: string
          customer_last_name: string
          customer_phone: string
          customer_type: string
          id: string
          status: string
          test_drive_checklist: Json
          test_drive_date: string
          test_drive_duration: number
          test_drive_interested: boolean
          test_drive_km_end: number
          test_drive_km_start: number
          test_drive_route: string
          total_count: number
          updated_at: string
        }[]
      }
      send_team_message: {
        Args: {
          p_attachment_name?: string
          p_attachment_size_bytes?: number
          p_attachment_type?: string
          p_attachment_url?: string
          p_channel_id: string
          p_content: string
          p_idempotency_key?: string
          p_mention_user_ids?: string[]
          p_reply_to_id?: string
        }
        Returns: {
          attachment_name: string | null
          attachment_size_bytes: number | null
          attachment_type: string | null
          attachment_url: string | null
          channel_id: string
          content: string
          created_at: string
          dealership_id: string
          deleted_at: string | null
          id: string
          idempotency_key: string | null
          reply_to_id: string | null
          sender_id: string | null
          updated_at: string | null
        }
        SetofOptions: {
          from: "*"
          to: "team_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_car_primary_image: {
        Args: { p_car_id: string; p_image_id: string }
        Returns: Json
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      stare_cu_acces: { Args: { p_status: string }; Returns: boolean }
      starea_documentului: { Args: { p_data: string }; Returns: string }
      sterge_datele_firmei: {
        Args: { p_dealership_id: string; p_in_gol?: boolean }
        Returns: Json
      }
      submit_support_ticket: {
        Args: {
          p_attachments?: Json
          p_category: string
          p_message: string
          p_subject: string
        }
        Returns: string
      }
      sursele_functiilor: {
        Args: never
        Returns: {
          nume: string
          sursa: string
        }[]
      }
      sync_subscription_from_site: {
        Args: {
          p_billing_snapshot?: Json
          p_period_end?: string
          p_period_start?: string
          p_plan?: string
          p_stripe_customer_id?: string
          p_stripe_status?: string
          p_stripe_subscription_id?: string
          p_user_id: string
        }
        Returns: string
      }
      trimite_anunt: {
        Args: {
          p_dealership_id?: string
          p_link?: string
          p_mesaj: string
          p_titlu: string
        }
        Returns: number
      }
      unaccent: { Args: { "": string }; Returns: string }
      unfreeze_contract_chips: { Args: { body: Json }; Returns: Json }
      unreserve_car: {
        Args: { p_car_id: string; p_new_status?: string }
        Returns: undefined
      }
      update_gamification_settings: {
        Args: {
          p_dealership_id: string
          p_leaderboard_visible: boolean
          p_period: string
        }
        Returns: undefined
      }
      update_reservation_customer: {
        Args: {
          p_car_id?: string
          p_customer_id?: string
          p_reservation_id: string
        }
        Returns: undefined
      }
      update_service_order_atomic: {
        Args: { p_id: string; p_items?: Json; p_parts?: Json; p_updates: Json }
        Returns: {
          car_id: string
          client_request: string | null
          completed_at: string | null
          created_at: string
          created_by: string
          currency: string
          dealership_id: string
          estimated_completion: string | null
          exchange_rate: number | null
          id: string
          km_at_reception: number | null
          labor_total: number
          mechanic_id: string | null
          mechanic_text: string | null
          order_number: string
          parts_total: number
          priority: string
          reception_date: string
          status: string
          title: string | null
          total_amount: number
          updated_at: string
          warranty_until: string | null
        }
        SetofOptions: {
          from: "*"
          to: "service_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_task_assignees: {
        Args: { p_assignee_ids: string[]; p_task_id: string }
        Returns: undefined
      }
      update_task_with_assignees: {
        Args: { p_assignee_ids?: string[]; p_task_id: string; p_updates: Json }
        Returns: string
      }
      upsert_agent_targets: {
        Args: { p_dealership_id: string; p_targets: Json }
        Returns: undefined
      }
      urmatorul_numar: {
        Args: {
          p_an: number
          p_dealership_id: string
          p_fel: string
          p_pornire?: number
        }
        Returns: number
      }
      user_belongs_to_dealership: {
        Args: { _dealership_id: string; _user_id: string }
        Returns: boolean
      }
      valorile_permise_de_baza: {
        Args: never
        Returns: {
          coloana: string
          masa: string
          sursa: string
          valoare: string
        }[]
      }
      vechime_grupa: {
        Args: { c: Database["public"]["Tables"]["cars"]["Row"] }
        Returns: string
      }
      vechime_zile: {
        Args: { c: Database["public"]["Tables"]["cars"]["Row"] }
        Returns: number
      }
      verificarea_vederilor: {
        Args: never
        Returns: {
          are_dealership_id: boolean
          ocoleste_rls: boolean
          randuri_straine: number
          randuri_vazute: number
          vedere: string
          verdict: string
        }[]
      }
      zile_de_inactivitate: {
        Args: { p_acum?: string; p_inactiv_din: string }
        Returns: number
      }
      zile_prag_alerta: { Args: never; Returns: number }
      ziua_din_romania: { Args: never; Returns: string }
    }
    Enums: {
      app_role: "saas_admin" | "owner" | "agent"
      approval_status: "pending" | "approved" | "rejected"
      contract_status: "draft" | "signed" | "cancelled"
      customer_category: "retail" | "commercial" | "fleet"
      customer_type: "individual" | "business"
      invoice_status:
        | "draft"
        | "pending"
        | "paid"
        | "failed"
        | "refunded"
        | "void"
      lead_status:
        | "prospect"
        | "qualified"
        | "negotiation"
        | "contacted"
        | "proposal"
        | "closed_won"
        | "closed_lost"
      notification_type: "anunt"
      payment_method: "cash" | "bank_transfer" | "financing" | "leasing"
      pipeline_stage:
        | "prospect"
        | "qualified"
        | "needs_analysis"
        | "presentation"
        | "negotiation"
        | "closing"
        | "closed_won"
        | "closed_lost"
      subscription_plan_type: "basic" | "premium" | "enterprise"
      task_priority: "low" | "medium" | "high"
      task_status:
        | "pending"
        | "in_progress"
        | "completed"
        | "overdue"
        | "cancelled"
      vehicle_body_type:
        | "Sedan"
        | "SUV"
        | "Truck"
        | "Van"
        | "Coupe"
        | "Hatchback"
        | "Convertible"
        | "Wagon"
        | "Other"
      vehicle_condition: "new" | "used"
      vehicle_status: "available" | "reserved" | "sold" | "in_transit"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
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
      app_role: ["saas_admin", "owner", "agent"],
      approval_status: ["pending", "approved", "rejected"],
      contract_status: ["draft", "signed", "cancelled"],
      customer_category: ["retail", "commercial", "fleet"],
      customer_type: ["individual", "business"],
      invoice_status: [
        "draft",
        "pending",
        "paid",
        "failed",
        "refunded",
        "void",
      ],
      lead_status: [
        "prospect",
        "qualified",
        "negotiation",
        "contacted",
        "proposal",
        "closed_won",
        "closed_lost",
      ],
      notification_type: ["anunt"],
      payment_method: ["cash", "bank_transfer", "financing", "leasing"],
      pipeline_stage: [
        "prospect",
        "qualified",
        "needs_analysis",
        "presentation",
        "negotiation",
        "closing",
        "closed_won",
        "closed_lost",
      ],
      subscription_plan_type: ["basic", "premium", "enterprise"],
      task_priority: ["low", "medium", "high"],
      task_status: [
        "pending",
        "in_progress",
        "completed",
        "overdue",
        "cancelled",
      ],
      vehicle_body_type: [
        "Sedan",
        "SUV",
        "Truck",
        "Van",
        "Coupe",
        "Hatchback",
        "Convertible",
        "Wagon",
        "Other",
      ],
      vehicle_condition: ["new", "used"],
      vehicle_status: ["available", "reserved", "sold", "in_transit"],
    },
  },
} as const

