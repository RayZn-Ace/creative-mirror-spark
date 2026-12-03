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
      achievements: {
        Row: {
          created_at: string
          description: string
          icon: string
          id: string
          name: string
          points_reward: number
          sort_order: number
          tier: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          icon?: string
          id: string
          name: string
          points_reward?: number
          sort_order?: number
          tier?: string
        }
        Update: {
          created_at?: string
          description?: string
          icon?: string
          id?: string
          name?: string
          points_reward?: number
          sort_order?: number
          tier?: string
        }
        Relationships: []
      }
      ad_placements: {
        Row: {
          active: boolean
          click_url: string | null
          config: Json | null
          content: string | null
          created_at: string
          end_date: string | null
          event_id: string | null
          id: string
          image_url: string | null
          impression_count: number
          is_global: boolean
          max_impressions: number | null
          position: string | null
          sort_order: number | null
          start_date: string | null
          title: string
          type: Database["public"]["Enums"]["ad_placement_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          click_url?: string | null
          config?: Json | null
          content?: string | null
          created_at?: string
          end_date?: string | null
          event_id?: string | null
          id?: string
          image_url?: string | null
          impression_count?: number
          is_global?: boolean
          max_impressions?: number | null
          position?: string | null
          sort_order?: number | null
          start_date?: string | null
          title: string
          type: Database["public"]["Enums"]["ad_placement_type"]
          updated_at?: string
        }
        Update: {
          active?: boolean
          click_url?: string | null
          config?: Json | null
          content?: string | null
          created_at?: string
          end_date?: string | null
          event_id?: string | null
          id?: string
          image_url?: string | null
          impression_count?: number
          is_global?: boolean
          max_impressions?: number | null
          position?: string | null
          sort_order?: number | null
          start_date?: string | null
          title?: string
          type?: Database["public"]["Enums"]["ad_placement_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ad_placements_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_posts: {
        Row: {
          category: string | null
          content: string | null
          created_at: string
          excerpt: string | null
          id: string
          published_at: string | null
          reading_time: string | null
          slug: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          content?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          published_at?: string | null
          reading_time?: string | null
          slug: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          content?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          published_at?: string | null
          reading_time?: string | null
          slug?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      coupons: {
        Row: {
          active: boolean
          code: string
          created_at: string
          description: string | null
          discount_type: string
          discount_value: number
          event_id: string | null
          id: string
          max_uses: number | null
          min_order_amount: number | null
          updated_at: string
          used_count: number
          valid_from: string | null
          valid_until: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          code: string
          created_at?: string
          description?: string | null
          discount_type?: string
          discount_value?: number
          event_id?: string | null
          id?: string
          max_uses?: number | null
          min_order_amount?: number | null
          updated_at?: string
          used_count?: number
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          active?: boolean
          code?: string
          created_at?: string
          description?: string | null
          discount_type?: string
          discount_value?: number
          event_id?: string | null
          id?: string
          max_uses?: number | null
          min_order_amount?: number | null
          updated_at?: string
          used_count?: number
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coupons_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_roles: {
        Row: {
          color: string
          created_at: string
          display_name: string
          id: string
          is_system: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          color?: string
          created_at?: string
          display_name: string
          id?: string
          is_system?: boolean
          name: string
        }
        Update: {
          color?: string
          created_at?: string
          display_name?: string
          id?: string
          is_system?: boolean
          name?: string
        }
        Relationships: []
      }
      customer_favorites: {
        Row: {
          created_at: string
          event_id: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      customer_profiles: {
        Row: {
          address: string | null
          avatar_url: string | null
          birth_date: string | null
          birthday_bonus_year: number | null
          city: string | null
          country: string | null
          created_at: string
          display_name: string | null
          id: string
          phone: string | null
          preferred_cities: string[] | null
          push_enabled: boolean
          push_preferences: NonNullable<Json>
          referral_code: string | null
          referred_by_code: string | null
          show_attendance: boolean
          updated_at: string
          user_id: string
          zip: string | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          avatar_url?: string | null
          birth_date?: string | null
          birthday_bonus_year?: number | null
          city?: string | null
          country?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          phone?: string | null
          preferred_cities?: string[] | null
          push_enabled?: boolean
          push_preferences?: NonNullable<Json>
          referral_code?: string | null
          referred_by_code?: string | null
          show_attendance?: boolean
          updated_at?: string
          user_id: string
          zip?: string | null
        }
        Update: {
          address?: string | null
          avatar_url?: string | null
          birth_date?: string | null
          birthday_bonus_year?: number | null
          city?: string | null
          country?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          phone?: string | null
          preferred_cities?: string[] | null
          push_enabled?: boolean
          push_preferences?: NonNullable<Json>
          referral_code?: string | null
          referred_by_code?: string | null
          show_attendance?: boolean
          updated_at?: string
          user_id?: string
          zip?: string | null
        }
        Relationships: []
      }
      dashboard_layouts: {
        Row: {
          created_at: string
          id: string
          layout: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          layout?: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          layout?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      event_series: {
        Row: {
          city: string | null
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          slug: string
          sort_order: number | null
          status: string | null
          subtitle: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          slug: string
          sort_order?: number | null
          status?: string | null
          subtitle?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          city?: string | null
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          slug?: string
          sort_order?: number | null
          status?: string | null
          subtitle?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      events: {
        Row: {
          box_office_enabled: boolean | null
          box_office_price: number | null
          city: string | null
          created_at: string
          date: string | null
          description: string | null
          end_time: string | null
          highlight: boolean | null
          id: string
          image_url: string | null
          info_sections: Json | null
          insurance_amount: number | null
          insurance_enabled: boolean | null
          is_16plus: boolean | null
          location_address: string | null
          location_name: string | null
          lounge_enabled: boolean | null
          lounge_view_mode: string | null
          max_capacity: number | null
          muttizettel: boolean | null
          open_air: boolean | null
          series_id: string | null
          service_fee_enabled: boolean | null
          service_fee_mode: string | null
          service_fee_type: string | null
          service_fee_value: number | null
          service_fee_vat: number | null
          slug: string
          sold_out: boolean | null
          sort_order: number | null
          status: string | null
          subtitle: string | null
          tag: string | null
          ticket_link: string | null
          time: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          box_office_enabled?: boolean | null
          box_office_price?: number | null
          city?: string | null
          created_at?: string
          date?: string | null
          description?: string | null
          end_time?: string | null
          highlight?: boolean | null
          id?: string
          image_url?: string | null
          info_sections?: Json | null
          insurance_amount?: number | null
          insurance_enabled?: boolean | null
          is_16plus?: boolean | null
          location_address?: string | null
          location_name?: string | null
          lounge_enabled?: boolean | null
          lounge_view_mode?: string | null
          max_capacity?: number | null
          muttizettel?: boolean | null
          open_air?: boolean | null
          series_id?: string | null
          service_fee_enabled?: boolean | null
          service_fee_mode?: string | null
          service_fee_type?: string | null
          service_fee_value?: number | null
          service_fee_vat?: number | null
          slug: string
          sold_out?: boolean | null
          sort_order?: number | null
          status?: string | null
          subtitle?: string | null
          tag?: string | null
          ticket_link?: string | null
          time?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          box_office_enabled?: boolean | null
          box_office_price?: number | null
          city?: string | null
          created_at?: string
          date?: string | null
          description?: string | null
          end_time?: string | null
          highlight?: boolean | null
          id?: string
          image_url?: string | null
          info_sections?: Json | null
          insurance_amount?: number | null
          insurance_enabled?: boolean | null
          is_16plus?: boolean | null
          location_address?: string | null
          location_name?: string | null
          lounge_enabled?: boolean | null
          lounge_view_mode?: string | null
          max_capacity?: number | null
          muttizettel?: boolean | null
          open_air?: boolean | null
          series_id?: string | null
          service_fee_enabled?: boolean | null
          service_fee_mode?: string | null
          service_fee_type?: string | null
          service_fee_value?: number | null
          service_fee_vat?: number | null
          slug?: string
          sold_out?: boolean | null
          sort_order?: number | null
          status?: string | null
          subtitle?: string | null
          tag?: string | null
          ticket_link?: string | null
          time?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "event_series"
            referencedColumns: ["id"]
          },
        ]
      }
      friendships: {
        Row: {
          addressee_id: string
          created_at: string
          id: string
          requester_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          addressee_id: string
          created_at?: string
          id?: string
          requester_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          addressee_id?: string
          created_at?: string
          id?: string
          requester_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      lounge_bookings: {
        Row: {
          admin_notes: string | null
          created_at: string
          customer_email: string
          customer_name: string
          customer_phone: string | null
          event_id: string
          id: string
          lounge_id: string
          message: string | null
          party_size: number | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          created_at?: string
          customer_email: string
          customer_name: string
          customer_phone?: string | null
          event_id: string
          id?: string
          lounge_id: string
          message?: string | null
          party_size?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          created_at?: string
          customer_email?: string
          customer_name?: string
          customer_phone?: string | null
          event_id?: string
          id?: string
          lounge_id?: string
          message?: string | null
          party_size?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lounge_bookings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lounge_bookings_lounge_id_fkey"
            columns: ["lounge_id"]
            isOneToOne: false
            referencedRelation: "lounges"
            referencedColumns: ["id"]
          },
        ]
      }
      lounges: {
        Row: {
          active: boolean
          created_at: string
          description: string | null
          event_id: string
          id: string
          image_url: string | null
          images: string[] | null
          max_persons: number | null
          min_persons: number | null
          name: string
          position_h: number | null
          position_w: number | null
          position_x: number | null
          position_y: number | null
          price: number | null
          sort_order: number | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          description?: string | null
          event_id: string
          id?: string
          image_url?: string | null
          images?: string[] | null
          max_persons?: number | null
          min_persons?: number | null
          name: string
          position_h?: number | null
          position_w?: number | null
          position_x?: number | null
          position_y?: number | null
          price?: number | null
          sort_order?: number | null
          status?: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          description?: string | null
          event_id?: string
          id?: string
          image_url?: string | null
          images?: string[] | null
          max_persons?: number | null
          min_persons?: number | null
          name?: string
          position_h?: number | null
          position_w?: number | null
          position_x?: number | null
          position_y?: number | null
          price?: number | null
          sort_order?: number | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lounges_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_points: {
        Row: {
          created_at: string
          id: string
          metadata: NonNullable<Json>
          order_id: string | null
          points: number
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          order_id?: string | null
          points: number
          reason: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          order_id?: string | null
          points?: number
          reason?: string
          user_id?: string
        }
        Relationships: []
      }
      media_albums: {
        Row: {
          cover_image_url: string | null
          created_at: string
          description: string | null
          event_date: string | null
          event_id: string | null
          event_id_ref: string | null
          id: string
          location: string | null
          photo_count: number
          slug: string
          sort_order: number | null
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          event_date?: string | null
          event_id?: string | null
          event_id_ref?: string | null
          id?: string
          location?: string | null
          photo_count?: number
          slug: string
          sort_order?: number | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          cover_image_url?: string | null
          created_at?: string
          description?: string | null
          event_date?: string | null
          event_id?: string | null
          event_id_ref?: string | null
          id?: string
          location?: string | null
          photo_count?: number
          slug?: string
          sort_order?: number | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_albums_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_albums_event_id_ref_fkey"
            columns: ["event_id_ref"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      media_photos: {
        Row: {
          album_id: string
          caption: string | null
          created_at: string
          id: string
          image_url: string
          media_type: string
          sort_order: number | null
          thumbnail_url: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          album_id: string
          caption?: string | null
          created_at?: string
          id?: string
          image_url: string
          media_type?: string
          sort_order?: number | null
          thumbnail_url?: string | null
          video_url?: string | null
        }
        Update: {
          album_id?: string
          caption?: string | null
          created_at?: string
          id?: string
          image_url?: string
          media_type?: string
          sort_order?: number | null
          thumbnail_url?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "media_photos_album_id_fkey"
            columns: ["album_id"]
            isOneToOne: false
            referencedRelation: "media_albums"
            referencedColumns: ["id"]
          },
        ]
      }
      member_goodies: {
        Row: {
          code: string | null
          color: string | null
          created_at: string
          created_by: string | null
          description: string | null
          event_id: string | null
          expires_at: string | null
          icon: string | null
          id: string
          metadata: NonNullable<Json>
          redeemed_at: string | null
          redeemed_by: string | null
          status: string
          title: string
          type: string
          updated_at: string
          user_id: string
          value: number | null
          value_type: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          event_id?: string | null
          expires_at?: string | null
          icon?: string | null
          id?: string
          metadata?: NonNullable<Json>
          redeemed_at?: string | null
          redeemed_by?: string | null
          status?: string
          title: string
          type?: string
          updated_at?: string
          user_id: string
          value?: number | null
          value_type?: string | null
        }
        Update: {
          code?: string | null
          color?: string | null
          created_at?: string
          created_by?: string | null
          description?: string | null
          event_id?: string | null
          expires_at?: string | null
          icon?: string | null
          id?: string
          metadata?: NonNullable<Json>
          redeemed_at?: string | null
          redeemed_by?: string | null
          status?: string
          title?: string
          type?: string
          updated_at?: string
          user_id?: string
          value?: number | null
          value_type?: string | null
        }
        Relationships: []
      }
      muttizettel_submissions: {
        Row: {
          child_address: string | null
          child_birthdate: string
          child_city: string | null
          child_name: string
          child_phone: string | null
          child_zip: string | null
          companion_birthdate: string | null
          companion_name: string | null
          companion_phone: string | null
          created_at: string
          event_id: string | null
          event_name: string | null
          id: string
          notes: string | null
          parent_address: string | null
          parent_birthdate: string | null
          parent_city: string | null
          parent_country: string | null
          parent_email: string | null
          parent_name: string
          parent_phone: string
          parent_zip: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          child_address?: string | null
          child_birthdate: string
          child_city?: string | null
          child_name: string
          child_phone?: string | null
          child_zip?: string | null
          companion_birthdate?: string | null
          companion_name?: string | null
          companion_phone?: string | null
          created_at?: string
          event_id?: string | null
          event_name?: string | null
          id?: string
          notes?: string | null
          parent_address?: string | null
          parent_birthdate?: string | null
          parent_city?: string | null
          parent_country?: string | null
          parent_email?: string | null
          parent_name: string
          parent_phone: string
          parent_zip?: string | null
          status?: string
        }
        Update: {
          child_address?: string | null
          child_birthdate?: string
          child_city?: string | null
          child_name?: string
          child_phone?: string | null
          child_zip?: string | null
          companion_birthdate?: string | null
          companion_name?: string | null
          companion_phone?: string | null
          created_at?: string
          event_id?: string | null
          event_name?: string | null
          id?: string
          notes?: string | null
          parent_address?: string | null
          parent_birthdate?: string | null
          parent_city?: string | null
          parent_country?: string | null
          parent_email?: string | null
          parent_name?: string
          parent_phone?: string
          parent_zip?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "muttizettel_submissions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_list_members: {
        Row: {
          created_at: string
          id: string
          list_id: string
          subscriber_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          list_id: string
          subscriber_id: string
        }
        Update: {
          created_at?: string
          id?: string
          list_id?: string
          subscriber_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "newsletter_list_members_list_id_fkey"
            columns: ["list_id"]
            isOneToOne: false
            referencedRelation: "newsletter_lists"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "newsletter_list_members_subscriber_id_fkey"
            columns: ["subscriber_id"]
            isOneToOne: false
            referencedRelation: "newsletter_subscribers"
            referencedColumns: ["id"]
          },
        ]
      }
      newsletter_lists: {
        Row: {
          color: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      newsletter_subscribers: {
        Row: {
          birth_date: string | null
          city: string | null
          created_at: string
          email: string
          id: string
          name: string | null
          source: string | null
          tags: string[] | null
          unsubscribed: boolean | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birth_date?: string | null
          city?: string | null
          created_at?: string
          email: string
          id?: string
          name?: string | null
          source?: string | null
          tags?: string[] | null
          unsubscribed?: boolean | null
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          city?: string | null
          created_at?: string
          email?: string
          id?: string
          name?: string | null
          source?: string | null
          tags?: string[] | null
          unsubscribed?: boolean | null
          updated_at?: string
        }
        Relationships: []
      }
      order_refunds: {
        Row: {
          amount_minor: number
          cancelled_ticket_ids: string[]
          completed_at: string | null
          created_at: string
          currency: string
          failure_code: string | null
          id: string
          mode: string
          order_id: string
          provider: string
          provider_payment_id: string
          provider_refund_id: string | null
          provider_status: string | null
          reason: string | null
          requested_by: string
          status: string
        }
        ComputedFields: never
        Insert: {
          amount_minor: number
          cancelled_ticket_ids?: string[]
          completed_at?: string | null
          created_at?: string
          currency: string
          failure_code?: string | null
          id?: string
          mode: string
          order_id: string
          provider?: string
          provider_payment_id: string
          provider_refund_id?: string | null
          provider_status?: string | null
          reason?: string | null
          requested_by: string
          status?: string
        }
        Update: {
          amount_minor?: number
          cancelled_ticket_ids?: string[]
          completed_at?: string | null
          created_at?: string
          currency?: string
          failure_code?: string | null
          id?: string
          mode?: string
          order_id?: string
          provider?: string
          provider_payment_id?: string
          provider_refund_id?: string | null
          provider_status?: string | null
          reason?: string | null
          requested_by?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_refunds_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          birth_date: string | null
          checkout_attempt_id: string | null
          checkout_request_hash: string | null
          coupon_id: string | null
          created_at: string
          currency: string
          email: string
          event_id: string | null
          id: string
          insurance_fee: number | null
          invoice_number: string | null
          items: NonNullable<Json>
          mollie_payment_id: string | null
          name: string | null
          owner_user_id: string | null
          paid_at: string | null
          payment_provider: string | null
          payment_reconciliation_required: boolean
          payment_started_at: string | null
          phone: string | null
          provider_amount_minor: number | null
          redirect_url: string | null
          refund_status: string | null
          refunded_amount_minor: number | null
          refunded_at: string | null
          reservation_expires_at: string | null
          reservation_next_verify_at: string | null
          reservation_released_at: string | null
          reservation_review_reason: string | null
          reservation_scarcity_expires_at: string | null
          reservation_verification_claimed_at: string | null
          service_fee: number
          status: string
          stripe_payment_id: string | null
          ticket_email_state: string | null
          total_amount: number
          updated_at: string
          award_loyalty_for_paid_order_backfill: undefined | null
        }
        ComputedFields: "award_loyalty_for_paid_order_backfill"
        Insert: {
          birth_date?: string | null
          checkout_attempt_id?: string | null
          checkout_request_hash?: string | null
          coupon_id?: string | null
          created_at?: string
          currency?: string
          email: string
          event_id?: string | null
          id?: string
          insurance_fee?: number | null
          invoice_number?: string | null
          items?: NonNullable<Json>
          mollie_payment_id?: string | null
          name?: string | null
          owner_user_id?: string | null
          paid_at?: string | null
          payment_provider?: string | null
          payment_reconciliation_required?: boolean
          payment_started_at?: string | null
          phone?: string | null
          provider_amount_minor?: number | null
          redirect_url?: string | null
          refund_status?: string | null
          refunded_amount_minor?: number | null
          refunded_at?: string | null
          reservation_expires_at?: string | null
          reservation_next_verify_at?: string | null
          reservation_released_at?: string | null
          reservation_review_reason?: string | null
          reservation_scarcity_expires_at?: string | null
          reservation_verification_claimed_at?: string | null
          service_fee?: number
          status?: string
          stripe_payment_id?: string | null
          ticket_email_state?: string | null
          total_amount?: number
          updated_at?: string
        }
        Update: {
          birth_date?: string | null
          checkout_attempt_id?: string | null
          checkout_request_hash?: string | null
          coupon_id?: string | null
          created_at?: string
          currency?: string
          email?: string
          event_id?: string | null
          id?: string
          insurance_fee?: number | null
          invoice_number?: string | null
          items?: NonNullable<Json>
          mollie_payment_id?: string | null
          name?: string | null
          owner_user_id?: string | null
          paid_at?: string | null
          payment_provider?: string | null
          payment_reconciliation_required?: boolean
          payment_started_at?: string | null
          phone?: string | null
          provider_amount_minor?: number | null
          redirect_url?: string | null
          refund_status?: string | null
          refunded_amount_minor?: number | null
          refunded_at?: string | null
          reservation_expires_at?: string | null
          reservation_next_verify_at?: string | null
          reservation_released_at?: string | null
          reservation_review_reason?: string | null
          reservation_scarcity_expires_at?: string | null
          reservation_verification_claimed_at?: string | null
          service_fee?: number
          status?: string
          stripe_payment_id?: string | null
          ticket_email_state?: string | null
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "orders_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      page_contents: {
        Row: {
          content: Json | null
          id: string
          page_key: string
          title: string | null
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          content?: Json | null
          id?: string
          page_key: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          content?: Json | null
          id?: string
          page_key?: string
          title?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      page_visits: {
        Row: {
          created_at: string
          id: string
          left_at: string | null
          page_url: string | null
          referrer: string | null
          referrer_source: string | null
          session_id: string
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          left_at?: string | null
          page_url?: string | null
          referrer?: string | null
          referrer_source?: string | null
          session_id: string
          user_agent?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          left_at?: string | null
          page_url?: string | null
          referrer?: string | null
          referrer_source?: string | null
          session_id?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      partners: {
        Row: {
          active: boolean
          company: string | null
          created_at: string
          created_by: string | null
          email: string
          id: string
          name: string
          notes: string | null
          permissions: string[]
          series_ids: string[]
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          company?: string | null
          created_at?: string
          created_by?: string | null
          email: string
          id?: string
          name: string
          notes?: string | null
          permissions?: string[]
          series_ids?: string[]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          active?: boolean
          company?: string | null
          created_at?: string
          created_by?: string | null
          email?: string
          id?: string
          name?: string
          notes?: string | null
          permissions?: string[]
          series_ids?: string[]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      pending_invitations: {
        Row: {
          claimed: boolean
          created_at: string
          email: string
          id: string
          invited_by: string | null
          role: Database["public"]["Enums"]["app_role"]
          series_ids: string[]
        }
        ComputedFields: never
        Insert: {
          claimed?: boolean
          created_at?: string
          email: string
          id?: string
          invited_by?: string | null
          role: Database["public"]["Enums"]["app_role"]
          series_ids?: string[]
        }
        Update: {
          claimed?: boolean
          created_at?: string
          email?: string
          id?: string
          invited_by?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          series_ids?: string[]
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      push_campaigns: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          deep_link: string | null
          failed_count: number
          id: string
          image_url: string | null
          opened_count: number
          sent_at: string | null
          sent_count: number
          status: string
          target_filter: NonNullable<Json>
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          created_by?: string | null
          deep_link?: string | null
          failed_count?: number
          id?: string
          image_url?: string | null
          opened_count?: number
          sent_at?: string | null
          sent_count?: number
          status?: string
          target_filter?: NonNullable<Json>
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          deep_link?: string | null
          failed_count?: number
          id?: string
          image_url?: string | null
          opened_count?: number
          sent_at?: string | null
          sent_count?: number
          status?: string
          target_filter?: NonNullable<Json>
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_tokens: {
        Row: {
          active: boolean
          created_at: string
          device_id: string | null
          id: string
          last_seen_at: string
          platform: string
          preferences: NonNullable<Json>
          preferred_cities: string[] | null
          token: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          device_id?: string | null
          id?: string
          last_seen_at?: string
          platform: string
          preferences?: NonNullable<Json>
          preferred_cities?: string[] | null
          token: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          device_id?: string | null
          id?: string
          last_seen_at?: string
          platform?: string
          preferences?: NonNullable<Json>
          preferred_cities?: string[] | null
          token?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      referrals: {
        Row: {
          code: string
          created_at: string
          id: string
          referee_user_id: string
          referrer_user_id: string
          reward_points_referee: number
          reward_points_referrer: number
          rewarded_at: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          referee_user_id: string
          referrer_user_id: string
          reward_points_referee?: number
          reward_points_referrer?: number
          rewarded_at?: string | null
          status?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          referee_user_id?: string
          referrer_user_id?: string
          reward_points_referee?: number
          reward_points_referrer?: number
          rewarded_at?: string | null
          status?: string
        }
        Relationships: []
      }
      reservation_job_control: {
        Row: {
          job_id: number | null
          singleton: boolean
        }
        ComputedFields: never
        Insert: {
          job_id?: number | null
          singleton?: boolean
        }
        Update: {
          job_id?: number | null
          singleton?: boolean
        }
        Relationships: []
      }
      role_permissions: {
        Row: {
          granted: boolean
          id: string
          permission: string
          role: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          granted?: boolean
          id?: string
          permission: string
          role: string
          updated_at?: string
        }
        Update: {
          granted?: boolean
          id?: string
          permission?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      scanner_links: {
        Row: {
          active: boolean
          created_at: string
          created_by: string | null
          event_id: string | null
          expires_at: string | null
          id: string
          label: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          event_id?: string | null
          expires_at?: string | null
          id?: string
          label?: string | null
          token?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          created_by?: string | null
          event_id?: string | null
          expires_at?: string | null
          id?: string
          label?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "scanner_links_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      series_managers: {
        Row: {
          created_at: string
          id: string
          series_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          series_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          series_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "series_managers_series_id_fkey"
            columns: ["series_id"]
            isOneToOne: false
            referencedRelation: "event_series"
            referencedColumns: ["id"]
          },
        ]
      }
      settings: {
        Row: {
          id: string
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          id?: string
          key: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Update: {
          id?: string
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      support_messages: {
        Row: {
          attachments: Json | null
          content: string
          created_at: string
          id: string
          is_internal: boolean | null
          sender_email: string | null
          sender_name: string | null
          sender_type: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          attachments?: Json | null
          content: string
          created_at?: string
          id?: string
          is_internal?: boolean | null
          sender_email?: string | null
          sender_name?: string | null
          sender_type?: string
          ticket_id: string
        }
        Update: {
          attachments?: Json | null
          content?: string
          created_at?: string
          id?: string
          is_internal?: boolean | null
          sender_email?: string | null
          sender_name?: string | null
          sender_type?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_ticket_id_fkey"
            columns: ["ticket_id"]
            isOneToOne: false
            referencedRelation: "support_tickets"
            referencedColumns: ["id"]
          },
        ]
      }
      support_tickets: {
        Row: {
          assigned_to: string | null
          category: Database["public"]["Enums"]["support_category"]
          created_at: string
          customer_email: string
          customer_name: string | null
          event_id: string | null
          id: string
          metadata: Json | null
          order_id: string | null
          priority: Database["public"]["Enums"]["support_priority"]
          resolved_at: string | null
          source: string | null
          status: Database["public"]["Enums"]["support_status"]
          subject: string
          ticket_number: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          assigned_to?: string | null
          category?: Database["public"]["Enums"]["support_category"]
          created_at?: string
          customer_email: string
          customer_name?: string | null
          event_id?: string | null
          id?: string
          metadata?: Json | null
          order_id?: string | null
          priority?: Database["public"]["Enums"]["support_priority"]
          resolved_at?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["support_status"]
          subject: string
          ticket_number?: number
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          category?: Database["public"]["Enums"]["support_category"]
          created_at?: string
          customer_email?: string
          customer_name?: string | null
          event_id?: string | null
          id?: string
          metadata?: Json | null
          order_id?: string | null
          priority?: Database["public"]["Enums"]["support_priority"]
          resolved_at?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["support_status"]
          subject?: string
          ticket_number?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_tickets_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "support_tickets_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_categories: {
        Row: {
          badge: string | null
          category_group: string | null
          coming_soon: boolean | null
          created_at: string
          currency: string | null
          description: string | null
          event_id: string
          features: string[] | null
          group_size: number | null
          id: string
          internal_only: boolean | null
          kvk_enabled: boolean | null
          kvk_max_percent: number | null
          kvk_min_percent: number | null
          max_capacity: number | null
          name: string
          price: number
          sale_end: string | null
          sale_start: string | null
          sold_out: boolean | null
          sort_order: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          badge?: string | null
          category_group?: string | null
          coming_soon?: boolean | null
          created_at?: string
          currency?: string | null
          description?: string | null
          event_id: string
          features?: string[] | null
          group_size?: number | null
          id?: string
          internal_only?: boolean | null
          kvk_enabled?: boolean | null
          kvk_max_percent?: number | null
          kvk_min_percent?: number | null
          max_capacity?: number | null
          name: string
          price?: number
          sale_end?: string | null
          sale_start?: string | null
          sold_out?: boolean | null
          sort_order?: number | null
          updated_at?: string
        }
        Update: {
          badge?: string | null
          category_group?: string | null
          coming_soon?: boolean | null
          created_at?: string
          currency?: string | null
          description?: string | null
          event_id?: string
          features?: string[] | null
          group_size?: number | null
          id?: string
          internal_only?: boolean | null
          kvk_enabled?: boolean | null
          kvk_max_percent?: number | null
          kvk_min_percent?: number | null
          max_capacity?: number | null
          name?: string
          price?: number
          sale_end?: string | null
          sale_start?: string | null
          sold_out?: boolean | null
          sort_order?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ticket_categories_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      ticket_transfers: {
        Row: {
          completed_at: string | null
          created_at: string
          from_email: string
          from_user_id: string
          id: string
          message: string | null
          status: string
          ticket_id: string
          to_email: string
          to_name: string | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          from_email: string
          from_user_id: string
          id?: string
          message?: string | null
          status?: string
          ticket_id: string
          to_email: string
          to_name?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          from_email?: string
          from_user_id?: string
          id?: string
          message?: string | null
          status?: string
          ticket_id?: string
          to_email?: string
          to_name?: string | null
        }
        Relationships: []
      }
      ticket_verification_codes: {
        Row: {
          code: string
          created_at: string
          email: string
          expires_at: string
          id: string
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          verified?: boolean
        }
        Update: {
          code?: string
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          verified?: boolean
        }
        Relationships: []
      }
      tickets: {
        Row: {
          checked_in_at: string | null
          checked_in_by: string | null
          created_at: string
          event_id: string
          holder_email: string | null
          holder_name: string | null
          holder_user_id: string | null
          id: string
          order_id: string
          qr_code: string
          status: string
          ticket_category_id: string | null
        }
        ComputedFields: never
        Insert: {
          checked_in_at?: string | null
          checked_in_by?: string | null
          created_at?: string
          event_id: string
          holder_email?: string | null
          holder_name?: string | null
          holder_user_id?: string | null
          id?: string
          order_id: string
          qr_code: string
          status?: string
          ticket_category_id?: string | null
        }
        Update: {
          checked_in_at?: string | null
          checked_in_by?: string | null
          created_at?: string
          event_id?: string
          holder_email?: string | null
          holder_name?: string | null
          holder_user_id?: string | null
          id?: string
          order_id?: string
          qr_code?: string
          status?: string
          ticket_category_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tickets_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tickets_ticket_category_id_fkey"
            columns: ["ticket_category_id"]
            isOneToOne: false
            referencedRelation: "ticket_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      tracking_event_logs: {
        Row: {
          created_at: string
          event_data: Json | null
          event_name: string
          id: string
          page_url: string | null
          pixel_id: string | null
          provider: string
          test_mode: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_data?: Json | null
          event_name: string
          id?: string
          page_url?: string | null
          pixel_id?: string | null
          provider: string
          test_mode?: boolean
        }
        Update: {
          created_at?: string
          event_data?: Json | null
          event_name?: string
          id?: string
          page_url?: string | null
          pixel_id?: string | null
          provider?: string
          test_mode?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "tracking_event_logs_pixel_id_fkey"
            columns: ["pixel_id"]
            isOneToOne: false
            referencedRelation: "tracking_pixels"
            referencedColumns: ["id"]
          },
        ]
      }
      tracking_pixels: {
        Row: {
          config: Json | null
          created_at: string
          enabled: boolean
          id: string
          label: string | null
          pixel_id: string
          provider: string
          test_mode: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          config?: Json | null
          created_at?: string
          enabled?: boolean
          id?: string
          label?: string | null
          pixel_id: string
          provider: string
          test_mode?: boolean
          updated_at?: string
        }
        Update: {
          config?: Json | null
          created_at?: string
          enabled?: boolean
          id?: string
          label?: string | null
          pixel_id?: string
          provider?: string
          test_mode?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      u18_forms: {
        Row: {
          accept_newsletter: boolean
          access_token_hash: string | null
          created_at: string
          email: string
          event_date: string | null
          event_id: string | null
          event_title: string
          has_signature: boolean
          has_supervisor_signature: boolean
          id: string
          minor_address: string
          minor_birthday: string
          minor_city: string | null
          minor_country: string
          minor_name: string
          minor_phone: string
          minor_zip: string | null
          parent_address: string
          parent_birthday: string
          parent_city: string | null
          parent_country: string
          parent_name: string
          parent_phone: string
          parent_signature: string | null
          parent_zip: string | null
          supervisor_address: string | null
          supervisor_birthday: string | null
          supervisor_city: string | null
          supervisor_country: string | null
          supervisor_email: string | null
          supervisor_name: string | null
          supervisor_phone: string | null
          supervisor_signature: string | null
          supervisor_zip: string | null
        }
        ComputedFields: never
        Insert: {
          accept_newsletter?: boolean
          access_token_hash?: string | null
          created_at?: string
          email: string
          event_date?: string | null
          event_id?: string | null
          event_title: string
          has_signature?: boolean
          has_supervisor_signature?: boolean
          id?: string
          minor_address: string
          minor_birthday: string
          minor_city?: string | null
          minor_country?: string
          minor_name: string
          minor_phone: string
          minor_zip?: string | null
          parent_address: string
          parent_birthday: string
          parent_city?: string | null
          parent_country?: string
          parent_name: string
          parent_phone: string
          parent_signature?: string | null
          parent_zip?: string | null
          supervisor_address?: string | null
          supervisor_birthday?: string | null
          supervisor_city?: string | null
          supervisor_country?: string | null
          supervisor_email?: string | null
          supervisor_name?: string | null
          supervisor_phone?: string | null
          supervisor_signature?: string | null
          supervisor_zip?: string | null
        }
        Update: {
          accept_newsletter?: boolean
          access_token_hash?: string | null
          created_at?: string
          email?: string
          event_date?: string | null
          event_id?: string | null
          event_title?: string
          has_signature?: boolean
          has_supervisor_signature?: boolean
          id?: string
          minor_address?: string
          minor_birthday?: string
          minor_city?: string | null
          minor_country?: string
          minor_name?: string
          minor_phone?: string
          minor_zip?: string | null
          parent_address?: string
          parent_birthday?: string
          parent_city?: string | null
          parent_country?: string
          parent_name?: string
          parent_phone?: string
          parent_signature?: string | null
          parent_zip?: string | null
          supervisor_address?: string | null
          supervisor_birthday?: string | null
          supervisor_city?: string | null
          supervisor_country?: string | null
          supervisor_email?: string | null
          supervisor_name?: string | null
          supervisor_phone?: string | null
          supervisor_signature?: string | null
          supervisor_zip?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "u18_forms_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      user_achievements: {
        Row: {
          achievement_id: string
          id: string
          unlocked_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achievement_id: string
          id?: string
          unlocked_at?: string
          user_id: string
        }
        Update: {
          achievement_id?: string
          id?: string
          unlocked_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_achievements_achievement_id_fkey"
            columns: ["achievement_id"]
            isOneToOne: false
            referencedRelation: "achievements"
            referencedColumns: ["id"]
          },
        ]
      }
      user_music_connections: {
        Row: {
          access_token: string
          avatar_url: string | null
          created_at: string
          display_name: string | null
          id: string
          provider: string
          provider_user_id: string | null
          refresh_token: string | null
          scope: string | null
          token_expires_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token: string
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          provider: string
          provider_user_id?: string | null
          refresh_token?: string | null
          scope?: string | null
          token_expires_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          access_token?: string
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          id?: string
          provider?: string
          provider_user_id?: string | null
          refresh_token?: string | null
          scope?: string | null
          token_expires_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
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
      waitlist: {
        Row: {
          created_at: string
          email: string
          event_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          event_id: string
          id?: string
        }
        Update: {
          created_at?: string
          email?: string
          event_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "waitlist_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      allocate_order_invoice: { Args: { p_order: string }; Returns: string }
      apply_reservation_scarcity: {
        Args: { p_event: string }
        Returns: undefined
      }
      award_loyalty_for_paid_order_backfill: {
        Args: {
          r: Omit<
            Database["public"]["Tables"]["orders"]["Row"],
            Database["public"]["Tables"]["orders"]["ComputedFields"]
          >
        }
        Returns: undefined
      }
      begin_order_refund: {
        Args: {
          p_actor: string
          p_mode: string
          p_order: string
          p_reason: string
        }
        Returns: Json
      }
      claim_birthday_bonus: { Args: { _user_id: string }; Returns: Json }
      claim_customer_orders: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      claim_expired_reservations: {
        Args: { p_event: string }
        Returns: {
          birth_date: string | null
          checkout_attempt_id: string | null
          checkout_request_hash: string | null
          coupon_id: string | null
          created_at: string
          currency: string
          email: string
          event_id: string | null
          id: string
          insurance_fee: number | null
          invoice_number: string | null
          items: NonNullable<Json>
          mollie_payment_id: string | null
          name: string | null
          owner_user_id: string | null
          paid_at: string | null
          payment_provider: string | null
          payment_reconciliation_required: boolean
          payment_started_at: string | null
          phone: string | null
          provider_amount_minor: number | null
          redirect_url: string | null
          refund_status: string | null
          refunded_amount_minor: number | null
          refunded_at: string | null
          reservation_expires_at: string | null
          reservation_next_verify_at: string | null
          reservation_released_at: string | null
          reservation_review_reason: string | null
          reservation_scarcity_expires_at: string | null
          reservation_verification_claimed_at: string | null
          service_fee: number
          status: string
          stripe_payment_id: string | null
          ticket_email_state: string | null
          total_amount: number
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_referral: { Args: { _code: string }; Returns: Json }
      claim_reservation_batch: {
        Args: Record<PropertyKey, never>
        Returns: {
          birth_date: string | null
          checkout_attempt_id: string | null
          checkout_request_hash: string | null
          coupon_id: string | null
          created_at: string
          currency: string
          email: string
          event_id: string | null
          id: string
          insurance_fee: number | null
          invoice_number: string | null
          items: NonNullable<Json>
          mollie_payment_id: string | null
          name: string | null
          owner_user_id: string | null
          paid_at: string | null
          payment_provider: string | null
          payment_reconciliation_required: boolean
          payment_started_at: string | null
          phone: string | null
          provider_amount_minor: number | null
          redirect_url: string | null
          refund_status: string | null
          refunded_amount_minor: number | null
          refunded_at: string | null
          reservation_expires_at: string | null
          reservation_next_verify_at: string | null
          reservation_released_at: string | null
          reservation_review_reason: string | null
          reservation_scarcity_expires_at: string | null
          reservation_verification_claimed_at: string | null
          service_fee: number
          status: string
          stripe_payment_id: string | null
          ticket_email_state: string | null
          total_amount: number
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "orders"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      complete_order_refund: {
        Args: {
          p_provider_refund_id: string
          p_provider_status: string
          p_refund: string
        }
        Returns: Json
      }
      count_paid_orders: { Args: { _event_id: string }; Returns: number }
      create_missing_ticket_request: {
        Args: {
          _email: string
          _first_name: string
          _last_name: string
          _order_number: string
        }
        Returns: Json
      }
      fail_order_refund: {
        Args: { p_code: string; p_refund: string }
        Returns: boolean
      }
      finalize_ticket_payment: {
        Args: {
          p_amount: number
          p_currency: string
          p_order: string
          p_paid_at: string
          p_payment_id: string
          p_provider: string
          p_status: string
        }
        Returns: Json
      }
      generate_referral_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_order_confirmation: { Args: { _order_id: string }; Returns: Json }
      has_permission: {
        Args: { _permission: string; _user_id: string }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_series_manager: { Args: { _user_id: string }; Returns: boolean }
      manages_series: {
        Args: { _series_id: string; _user_id: string }
        Returns: boolean
      }
      partner_has_permission: {
        Args: { _permission: string; _user_id: string }
        Returns: boolean
      }
      preview_checkout_total: {
        Args: {
          p_code?: string
          p_event: string
          p_insurance?: boolean
          p_items: Json
        }
        Returns: Json
      }
      recent_purchases_public: {
        Args: { _limit?: number }
        Returns: {
          event_id: string
          first_name: string
          ticket_count: number
        }[]
      }
      reservation_fits: {
        Args: { p_event: string; p_exclude?: string; p_items: Json }
        Returns: boolean
      }
      reservation_inventory: {
        Args: { p_event: string; p_exclude?: string; p_now?: string }
        Returns: {
          available: number
          event_available: number
          event_reserved: number
          event_sold: number
          reserved: number
          scarce: boolean
          sold: number
          ticket_category_id: string
        }[]
      }
      reserve_checkout_attempt: {
        Args: { p_body: Json; p_provider: string }
        Returns: Json
      }
      reserve_ticket_order: {
        Args: { p_body: Json; p_provider: string }
        Returns: Json
      }
      series_ticket_counts: {
        Args: { p_series: string }
        Returns: {
          checked_in: number
          event_id: string
          sold: number
          ticket_category_id: string
        }[]
      }
      sold_tickets_by_category: {
        Args: { _event_id: string }
        Returns: {
          sold: number
          ticket_category_id: string
        }[]
      }
      sync_reservation_job: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      ticket_inventory: {
        Args: { p_event: string }
        Returns: {
          available: number
          event_available: number
          event_reserved: number
          event_sold: number
          reserved: number
          scarce: boolean
          sold: number
          ticket_category_id: string
        }[]
      }
      transfer_owned_ticket: {
        Args: {
          p_email: string
          p_message: string
          p_name: string
          p_ticket: string
        }
        Returns: Json
      }
    }
    Enums: {
      ad_placement_type:
        | "banner"
        | "popup"
        | "ticker"
        | "interstitial"
        | "ticket_ad"
      app_role: "admin" | "moderator" | "user" | "scanner"
      support_category:
        | "refund"
        | "support"
        | "job"
        | "collaboration"
        | "location"
        | "influencer"
        | "other"
      support_priority: "low" | "normal" | "high" | "urgent"
      support_status: "open" | "in_progress" | "waiting" | "resolved" | "closed"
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
      ad_placement_type: [
        "banner",
        "popup",
        "ticker",
        "interstitial",
        "ticket_ad",
      ],
      app_role: ["admin", "moderator", "user", "scanner"],
      support_category: [
        "refund",
        "support",
        "job",
        "collaboration",
        "location",
        "influencer",
        "other",
      ],
      support_priority: ["low", "normal", "high", "urgent"],
      support_status: ["open", "in_progress", "waiting", "resolved", "closed"],
    },
  },
} as const
