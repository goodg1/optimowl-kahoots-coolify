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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      approvals: {
        Row: {
          action: Database["public"]["Enums"]["approval_action"]
          comment: string | null
          created_at: string
          id: string
          post_id: string
          reviewer_id: string
          workspace_id: string
        }
        Insert: {
          action: Database["public"]["Enums"]["approval_action"]
          comment?: string | null
          created_at?: string
          id?: string
          post_id: string
          reviewer_id: string
          workspace_id: string
        }
        Update: {
          action?: Database["public"]["Enums"]["approval_action"]
          comment?: string | null
          created_at?: string
          id?: string
          post_id?: string
          reviewer_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "approvals_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "approvals_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_generations: {
        Row: {
          committed_post_ids: string[]
          created_at: string
          created_by: string
          id: string
          input: Json
          proposal: Json
          status: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          committed_post_ids?: string[]
          created_at?: string
          created_by: string
          id?: string
          input: Json
          proposal?: Json
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          committed_post_ids?: string[]
          created_at?: string
          created_by?: string
          id?: string
          input?: Json
          proposal?: Json
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: []
      }
      content_pillars: {
        Row: {
          color: string
          created_at: string
          description: string | null
          icon: string | null
          id: string
          name: string
          position: number
          target_percentage: number
          updated_at: string
          workspace_id: string
        }
        Insert: {
          color?: string
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          name: string
          position?: number
          target_percentage?: number
          updated_at?: string
          workspace_id: string
        }
        Update: {
          color?: string
          created_at?: string
          description?: string | null
          icon?: string | null
          id?: string
          name?: string
          position?: number
          target_percentage?: number
          updated_at?: string
          workspace_id?: string
        }
        Relationships: []
      }
      evergreen_items: {
        Row: {
          caption: string
          cooldown_days: number
          created_at: string
          created_by: string
          hashtags: string | null
          id: string
          image_brief: string | null
          last_used_at: string | null
          pillar_id: string | null
          platforms: Database["public"]["Enums"]["platform"][]
          source_post_id: string | null
          status: string
          updated_at: string
          use_count: number
          workspace_id: string
        }
        Insert: {
          caption: string
          cooldown_days?: number
          created_at?: string
          created_by: string
          hashtags?: string | null
          id?: string
          image_brief?: string | null
          last_used_at?: string | null
          pillar_id?: string | null
          platforms: Database["public"]["Enums"]["platform"][]
          source_post_id?: string | null
          status?: string
          updated_at?: string
          use_count?: number
          workspace_id: string
        }
        Update: {
          caption?: string
          cooldown_days?: number
          created_at?: string
          created_by?: string
          hashtags?: string | null
          id?: string
          image_brief?: string | null
          last_used_at?: string | null
          pillar_id?: string | null
          platforms?: Database["public"]["Enums"]["platform"][]
          source_post_id?: string | null
          status?: string
          updated_at?: string
          use_count?: number
          workspace_id?: string
        }
        Relationships: []
      }
      niche_date_cache: {
        Row: {
          created_at: string
          dates: Json
          id: string
          month_key: string
          niche: string
          region: string
        }
        Insert: {
          created_at?: string
          dates: Json
          id?: string
          month_key: string
          niche: string
          region: string
        }
        Update: {
          created_at?: string
          dates?: Json
          id?: string
          month_key?: string
          niche?: string
          region?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          link: string | null
          read_at: string | null
          title: string
          user_id: string
          workspace_id: string | null
        }
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title: string
          user_id: string
          workspace_id?: string | null
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          link?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
          workspace_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      oauth_states: {
        Row: {
          code_verifier: string
          created_at: string
          expires_at: string
          id: string
          platform: Database["public"]["Enums"]["platform"]
          redirect_to: string | null
          state: string
          user_id: string
          workspace_id: string
        }
        Insert: {
          code_verifier: string
          created_at?: string
          expires_at?: string
          id?: string
          platform: Database["public"]["Enums"]["platform"]
          redirect_to?: string | null
          state: string
          user_id: string
          workspace_id: string
        }
        Update: {
          code_verifier?: string
          created_at?: string
          expires_at?: string
          id?: string
          platform?: Database["public"]["Enums"]["platform"]
          redirect_to?: string | null
          state?: string
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oauth_states_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      post_comments: {
        Row: {
          author_id: string
          body: string
          created_at: string
          id: string
          mentioned_user_ids: string[]
          post_id: string
          workspace_id: string
        }
        Insert: {
          author_id: string
          body: string
          created_at?: string
          id?: string
          mentioned_user_ids?: string[]
          post_id: string
          workspace_id: string
        }
        Update: {
          author_id?: string
          body?: string
          created_at?: string
          id?: string
          mentioned_user_ids?: string[]
          post_id?: string
          workspace_id?: string
        }
        Relationships: []
      }
      post_media: {
        Row: {
          alt_text: string | null
          created_at: string
          id: string
          mime_type: string
          position: number
          post_id: string
          storage_path: string
          workspace_id: string
        }
        Insert: {
          alt_text?: string | null
          created_at?: string
          id?: string
          mime_type: string
          position?: number
          post_id: string
          storage_path: string
          workspace_id: string
        }
        Update: {
          alt_text?: string | null
          created_at?: string
          id?: string
          mime_type?: string
          position?: number
          post_id?: string
          storage_path?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_media_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_media_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      post_metrics: {
        Row: {
          captured_at: string
          clicks: number
          comments: number
          created_at: string
          engagement_rate: number
          follows: number
          id: string
          impressions: number
          likes: number
          platform: Database["public"]["Enums"]["platform"]
          post_id: string
          shares: number
          target_id: string
          workspace_id: string
        }
        Insert: {
          captured_at?: string
          clicks?: number
          comments?: number
          created_at?: string
          engagement_rate?: number
          follows?: number
          id?: string
          impressions?: number
          likes?: number
          platform: Database["public"]["Enums"]["platform"]
          post_id: string
          shares?: number
          target_id: string
          workspace_id: string
        }
        Update: {
          captured_at?: string
          clicks?: number
          comments?: number
          created_at?: string
          engagement_rate?: number
          follows?: number
          id?: string
          impressions?: number
          likes?: number
          platform?: Database["public"]["Enums"]["platform"]
          post_id?: string
          shares?: number
          target_id?: string
          workspace_id?: string
        }
        Relationships: []
      }
      post_pillars: {
        Row: {
          created_at: string
          pillar_id: string
          post_id: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          pillar_id: string
          post_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          pillar_id?: string
          post_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_pillars_pillar_id_fkey"
            columns: ["pillar_id"]
            isOneToOne: false
            referencedRelation: "content_pillars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_pillars_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_tags: {
        Row: {
          created_at: string
          id: string
          post_id: string
          tag: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          post_id: string
          tag: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          post_id?: string
          tag?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_tags_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_targets: {
        Row: {
          attempts: number
          caption: string
          created_at: string
          error_message: string | null
          id: string
          platform: Database["public"]["Enums"]["platform"]
          post_id: string
          published_at: string | null
          remote_url: string | null
          status: Database["public"]["Enums"]["target_status"]
          workspace_id: string
        }
        Insert: {
          attempts?: number
          caption?: string
          created_at?: string
          error_message?: string | null
          id?: string
          platform: Database["public"]["Enums"]["platform"]
          post_id: string
          published_at?: string | null
          remote_url?: string | null
          status?: Database["public"]["Enums"]["target_status"]
          workspace_id: string
        }
        Update: {
          attempts?: number
          caption?: string
          created_at?: string
          error_message?: string | null
          id?: string
          platform?: Database["public"]["Enums"]["platform"]
          post_id?: string
          published_at?: string | null
          remote_url?: string | null
          status?: Database["public"]["Enums"]["target_status"]
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_targets_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_targets_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          author_id: string
          base_caption: string
          created_at: string
          id: string
          requires_approval: boolean
          reviewer_id: string | null
          scheduled_at: string | null
          scheduled_at_pending: string | null
          source_evergreen_id: string | null
          source_template_id: string | null
          status: Database["public"]["Enums"]["post_status"]
          updated_at: string
          workspace_id: string
        }
        Insert: {
          author_id: string
          base_caption?: string
          created_at?: string
          id?: string
          requires_approval?: boolean
          reviewer_id?: string | null
          scheduled_at?: string | null
          scheduled_at_pending?: string | null
          source_evergreen_id?: string | null
          source_template_id?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          updated_at?: string
          workspace_id: string
        }
        Update: {
          author_id?: string
          base_caption?: string
          created_at?: string
          id?: string
          requires_approval?: boolean
          reviewer_id?: string | null
          scheduled_at?: string | null
          scheduled_at_pending?: string | null
          source_evergreen_id?: string | null
          source_template_id?: string | null
          status?: Database["public"]["Enums"]["post_status"]
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      recurring_templates: {
        Row: {
          created_at: string
          created_by: string
          id: string
          include_cta: boolean
          include_image_brief: boolean
          last_materialized_at: string | null
          name: string
          pillar_id: string | null
          platforms: Database["public"]["Enums"]["platform"][]
          prompt: string
          rrule: string
          status: string
          timezone: string
          tone: string | null
          updated_at: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          include_cta?: boolean
          include_image_brief?: boolean
          last_materialized_at?: string | null
          name: string
          pillar_id?: string | null
          platforms: Database["public"]["Enums"]["platform"][]
          prompt: string
          rrule: string
          status?: string
          timezone?: string
          tone?: string | null
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          include_cta?: boolean
          include_image_brief?: boolean
          last_materialized_at?: string | null
          name?: string
          pillar_id?: string | null
          platforms?: Database["public"]["Enums"]["platform"][]
          prompt?: string
          rrule?: string
          status?: string
          timezone?: string
          tone?: string | null
          updated_at?: string
          workspace_id?: string
        }
        Relationships: []
      }
      social_accounts: {
        Row: {
          access_token_iv: string | null
          api_configured: boolean
          avatar_url: string | null
          connected_at: string | null
          connected_by: string | null
          created_at: string
          display_name: string
          encrypted_access_token: string | null
          encrypted_refresh_token: string | null
          handle: string | null
          id: string
          last_publish_error: string | null
          last_token_refresh_at: string | null
          platform: Database["public"]["Enums"]["platform"]
          provider_account_id: string | null
          refresh_token_iv: string | null
          scopes: string[]
          token_expires_at: string | null
          workspace_id: string
        }
        Insert: {
          access_token_iv?: string | null
          api_configured?: boolean
          avatar_url?: string | null
          connected_at?: string | null
          connected_by?: string | null
          created_at?: string
          display_name: string
          encrypted_access_token?: string | null
          encrypted_refresh_token?: string | null
          handle?: string | null
          id?: string
          last_publish_error?: string | null
          last_token_refresh_at?: string | null
          platform: Database["public"]["Enums"]["platform"]
          provider_account_id?: string | null
          refresh_token_iv?: string | null
          scopes?: string[]
          token_expires_at?: string | null
          workspace_id: string
        }
        Update: {
          access_token_iv?: string | null
          api_configured?: boolean
          avatar_url?: string | null
          connected_at?: string | null
          connected_by?: string | null
          created_at?: string
          display_name?: string
          encrypted_access_token?: string | null
          encrypted_refresh_token?: string | null
          handle?: string | null
          id?: string
          last_publish_error?: string | null
          last_token_refresh_at?: string | null
          platform?: Database["public"]["Enums"]["platform"]
          provider_account_id?: string | null
          refresh_token_iv?: string | null
          scopes?: string[]
          token_expires_at?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_accounts_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_ai_settings: {
        Row: {
          base_url: string | null
          created_at: string
          default_model: string | null
          encrypted_api_key: string | null
          feature_overrides: Json
          key_hint: string | null
          key_iv: string | null
          last_test_ok: boolean | null
          last_tested_at: string | null
          provider: Database["public"]["Enums"]["ai_provider"]
          updated_at: string
          workspace_id: string
        }
        Insert: {
          base_url?: string | null
          created_at?: string
          default_model?: string | null
          encrypted_api_key?: string | null
          feature_overrides?: Json
          key_hint?: string | null
          key_iv?: string | null
          last_test_ok?: boolean | null
          last_tested_at?: string | null
          provider?: Database["public"]["Enums"]["ai_provider"]
          updated_at?: string
          workspace_id: string
        }
        Update: {
          base_url?: string | null
          created_at?: string
          default_model?: string | null
          encrypted_api_key?: string | null
          feature_overrides?: Json
          key_hint?: string | null
          key_iv?: string | null
          last_test_ok?: boolean | null
          last_tested_at?: string | null
          provider?: Database["public"]["Enums"]["ai_provider"]
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_ai_settings_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_brand_profile: {
        Row: {
          audience: string | null
          brand_color: string | null
          created_at: string
          languages: string[]
          logo_url: string | null
          niche: string | null
          region: string | null
          sample_posts: Json
          things_to_avoid: string | null
          updated_at: string
          voice_adjectives: string[]
          voice_summary: string | null
          workspace_id: string
        }
        Insert: {
          audience?: string | null
          brand_color?: string | null
          created_at?: string
          languages?: string[]
          logo_url?: string | null
          niche?: string | null
          region?: string | null
          sample_posts?: Json
          things_to_avoid?: string | null
          updated_at?: string
          voice_adjectives?: string[]
          voice_summary?: string | null
          workspace_id: string
        }
        Update: {
          audience?: string | null
          brand_color?: string | null
          created_at?: string
          languages?: string[]
          logo_url?: string | null
          niche?: string | null
          region?: string | null
          sample_posts?: Json
          things_to_avoid?: string | null
          updated_at?: string
          voice_adjectives?: string[]
          voice_summary?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_brand_profile_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string
          role: Database["public"]["Enums"]["workspace_role"]
          token: string
          workspace_id: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by: string
          role?: Database["public"]["Enums"]["workspace_role"]
          token?: string
          workspace_id: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string
          role?: Database["public"]["Enums"]["workspace_role"]
          token?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_invites_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_members: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["workspace_role"]
          user_id: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["workspace_role"]
          user_id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workspace_members_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspace_settings: {
        Row: {
          created_at: string
          evergreen_autofill: boolean
          evergreen_min_per_week: number
          onboarded_at: string | null
          preferred_post_hour: number
          timezone: string
          updated_at: string
          workspace_id: string
        }
        Insert: {
          created_at?: string
          evergreen_autofill?: boolean
          evergreen_min_per_week?: number
          onboarded_at?: string | null
          preferred_post_hour?: number
          timezone?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          evergreen_autofill?: boolean
          evergreen_min_per_week?: number
          onboarded_at?: string | null
          preferred_post_hour?: number
          timezone?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: []
      }
      workspaces: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
          slug: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          slug?: string
        }
        Relationships: []
      }
    }
    Views: {
      post_metrics_latest: {
        Row: {
          captured_at: string | null
          clicks: number | null
          comments: number | null
          engagement_rate: number | null
          follows: number | null
          id: string | null
          impressions: number | null
          likes: number | null
          platform: Database["public"]["Enums"]["platform"] | null
          post_id: string | null
          shares: number | null
          target_id: string | null
          workspace_id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      accept_workspace_invite: { Args: { _token: string }; Returns: string }
      best_posting_times: {
        Args: { _days?: number; _workspace: string }
        Returns: {
          avg_engagement_rate: number
          hour: number
          post_count: number
          weekday: number
        }[]
      }
      evergreen_promote_candidates: {
        Args: { _days?: number; _workspace: string }
        Returns: {
          avg_engagement_rate: number
          caption: string
          post_id: string
          total_impressions: number
        }[]
      }
      evergreen_retire_candidates: {
        Args: { _threshold?: number; _workspace: string }
        Returns: {
          avg_engagement_rate: number
          caption: string
          item_id: string
          use_count: number
        }[]
      }
      has_workspace_role: {
        Args: {
          _roles: Database["public"]["Enums"]["workspace_role"][]
          _user: string
          _workspace: string
        }
        Returns: boolean
      }
      is_workspace_member: {
        Args: { _user: string; _workspace: string }
        Returns: boolean
      }
      pillar_mix_last_30d: {
        Args: { _workspace: string }
        Returns: {
          actual_count: number
          actual_percentage: number
          color: string
          name: string
          pillar_id: string
          target_percentage: number
        }[]
      }
      pillar_performance: {
        Args: { _days?: number; _workspace: string }
        Returns: {
          avg_engagement_rate: number
          color: string
          name: string
          pillar_id: string
          post_count: number
          total_engagements: number
          total_impressions: number
        }[]
      }
      top_posts: {
        Args: { _days?: number; _limit?: number; _workspace: string }
        Returns: {
          avg_engagement_rate: number
          caption: string
          is_evergreen: boolean
          post_id: string
          scheduled_at: string
          total_engagements: number
          total_impressions: number
        }[]
      }
    }
    Enums: {
      ai_provider:
        | "lovable"
        | "openai"
        | "anthropic"
        | "google"
        | "openrouter"
        | "custom"
      approval_action: "approved" | "changes_requested" | "rejected"
      platform:
        | "x"
        | "linkedin"
        | "instagram"
        | "facebook"
        | "tiktok"
        | "threads"
      post_status:
        | "draft"
        | "pending_approval"
        | "scheduled"
        | "publishing"
        | "published"
        | "failed"
        | "needs_manual"
      target_status:
        | "pending"
        | "publishing"
        | "published"
        | "failed"
        | "needs_manual"
        | "posted_manually"
      workspace_role: "owner" | "admin" | "editor" | "approver"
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
      ai_provider: [
        "lovable",
        "openai",
        "anthropic",
        "google",
        "openrouter",
        "custom",
      ],
      approval_action: ["approved", "changes_requested", "rejected"],
      platform: ["x", "linkedin", "instagram", "facebook", "tiktok", "threads"],
      post_status: [
        "draft",
        "pending_approval",
        "scheduled",
        "publishing",
        "published",
        "failed",
        "needs_manual",
      ],
      target_status: [
        "pending",
        "publishing",
        "published",
        "failed",
        "needs_manual",
        "posted_manually",
      ],
      workspace_role: ["owner", "admin", "editor", "approver"],
    },
  },
} as const
