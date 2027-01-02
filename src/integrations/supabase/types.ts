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
    PostgrestVersion: "14.4"
  }
  public: {
    Tables: {
      achievements: {
        Row: {
          category: string
          created_at: string
          description: string
          icon: string | null
          id: string
          name: string
          rarity: string
          source: string
          threshold: number | null
          unlocked: boolean
          unlocked_at: string | null
          user_id: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string
          icon?: string | null
          id?: string
          name: string
          rarity?: string
          source?: string
          threshold?: number | null
          unlocked?: boolean
          unlocked_at?: string | null
          user_id: string
          xp?: number
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          icon?: string | null
          id?: string
          name?: string
          rarity?: string
          source?: string
          threshold?: number | null
          unlocked?: boolean
          unlocked_at?: string | null
          user_id?: string
          xp?: number
        }
        Relationships: []
      }
      activity_log: {
        Row: {
          created_at: string
          description: string
          event_type: string
          id: string
          user_id: string
          xp_amount: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          event_type: string
          id?: string
          user_id: string
          xp_amount?: number
        }
        Update: {
          created_at?: string
          description?: string
          event_type?: string
          id?: string
          user_id?: string
          xp_amount?: number
        }
        Relationships: []
      }
      agent_tasks: {
        Row: {
          agent_type: string
          completed_at: string | null
          created_at: string
          description: string
          id: string
          priority: number
          result: NonNullable<Json>
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          agent_type?: string
          completed_at?: string | null
          created_at?: string
          description?: string
          id?: string
          priority?: number
          result?: NonNullable<Json>
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          agent_type?: string
          completed_at?: string | null
          created_at?: string
          description?: string
          id?: string
          priority?: number
          result?: NonNullable<Json>
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_tokens: {
        Row: {
          calls: number
          day: string
          model: string
          tokens_in: number
          tokens_out: number
        }
        ComputedFields: never
        Insert: {
          calls?: number
          day: string
          model: string
          tokens_in?: number
          tokens_out?: number
        }
        Update: {
          calls?: number
          day?: string
          model?: string
          tokens_in?: number
          tokens_out?: number
        }
        Relationships: []
      }
      ai_usage: {
        Row: {
          calls: number
          day: string
          fn: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calls?: number
          day: string
          fn: string
          user_id: string
        }
        Update: {
          calls?: number
          day?: string
          fn?: string
          user_id?: string
        }
        Relationships: []
      }
      away_missions: {
        Row: {
          ask: string
          created_at: string
          finished_at: string | null
          id: string
          report: string | null
          sources: NonNullable<Json>
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ask: string
          created_at?: string
          finished_at?: string | null
          id?: string
          report?: string | null
          sources?: NonNullable<Json>
          status?: string
          user_id: string
        }
        Update: {
          ask?: string
          created_at?: string
          finished_at?: string | null
          id?: string
          report?: string | null
          sources?: NonNullable<Json>
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      beta_feedback: {
        Row: {
          app_version: string | null
          created_at: string
          description: string
          feedback_type: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          created_at?: string
          description: string
          feedback_type?: string
          id?: string
          user_id: string
        }
        Update: {
          app_version?: string | null
          created_at?: string
          description?: string
          feedback_type?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      buffs: {
        Row: {
          created_at: string
          description: string
          duration_hours: number | null
          effect_type: string
          expires_at: string | null
          id: string
          modifier_value: number
          name: string
          source: string
          stat_affected: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          duration_hours?: number | null
          effect_type?: string
          expires_at?: string | null
          id?: string
          modifier_value?: number
          name: string
          source?: string
          stat_affected?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          duration_hours?: number | null
          effect_type?: string
          expires_at?: string | null
          id?: string
          modifier_value?: number
          name?: string
          source?: string
          stat_affected?: string
          user_id?: string
        }
        Relationships: []
      }
      calendar_events: {
        Row: {
          all_day: boolean
          busy: boolean
          ends_at: string
          id: string
          starts_at: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          all_day?: boolean
          busy?: boolean
          ends_at: string
          id?: string
          starts_at: string
          title: string
          user_id: string
        }
        Update: {
          all_day?: boolean
          busy?: boolean
          ends_at?: string
          id?: string
          starts_at?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      calendar_links: {
        Row: {
          created_at: string
          error: string | null
          synced_at: string | null
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error?: string | null
          synced_at?: string | null
          url: string
          user_id: string
        }
        Update: {
          created_at?: string
          error?: string | null
          synced_at?: string | null
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      campaigns: {
        Row: {
          created_at: string
          goal: string
          id: string
          next_at: string
          outline: NonNullable<Json>
          status: string
          title: string
          user_id: string
          week: number
          weeks: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          goal: string
          id?: string
          next_at: string
          outline?: NonNullable<Json>
          status?: string
          title: string
          user_id: string
          week?: number
          weeks: number
        }
        Update: {
          created_at?: string
          goal?: string
          id?: string
          next_at?: string
          outline?: NonNullable<Json>
          status?: string
          title?: string
          user_id?: string
          week?: number
          weeks?: number
        }
        Relationships: []
      }
      chat_conversations: {
        Row: {
          created_at: string
          id: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "chat_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      client_errors: {
        Row: {
          at: string
          id: number
          message: string
          path: string | null
          stack: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          at?: string
          id?: never
          message: string
          path?: string | null
          stack?: string | null
          user_id?: string | null
        }
        Update: {
          at?: string
          id?: never
          message?: string
          path?: string | null
          stack?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      coin_purchases: {
        Row: {
          cents: number
          coins: number
          created_at: string
          environment: string
          pack: string
          payment_intent: string | null
          reversed_at: string | null
          session_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          cents: number
          coins: number
          created_at?: string
          environment: string
          pack: string
          payment_intent?: string | null
          reversed_at?: string | null
          session_id: string
          user_id?: string | null
        }
        Update: {
          cents?: number
          coins?: number
          created_at?: string
          environment?: string
          pack?: string
          payment_intent?: string | null
          reversed_at?: string | null
          session_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "coin_purchases_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "coin_purchases_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      comebacks: {
        Row: {
          expires: string
          lost: number
          made_at: string
          quest_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires: string
          lost: number
          made_at?: string
          quest_id?: string | null
          user_id: string
        }
        Update: {
          expires?: string
          lost?: number
          made_at?: string
          quest_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      composio_actions: {
        Row: {
          arguments: NonNullable<Json>
          created_at: string
          id: string
          result: string | null
          status: string
          summary: string
          tool_slug: string
          toolkit: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          arguments?: NonNullable<Json>
          created_at?: string
          id?: string
          result?: string | null
          status?: string
          summary?: string
          tool_slug: string
          toolkit: string
          user_id: string
        }
        Update: {
          arguments?: NonNullable<Json>
          created_at?: string
          id?: string
          result?: string | null
          status?: string
          summary?: string
          tool_slug?: string
          toolkit?: string
          user_id?: string
        }
        Relationships: []
      }
      daily_clears: {
        Row: {
          day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          user_id: string
        }
        Update: {
          day?: string
          user_id?: string
        }
        Relationships: []
      }
      day_checkins: {
        Row: {
          day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          user_id: string
        }
        Update: {
          day?: string
          user_id?: string
        }
        Relationships: []
      }
      direct_messages: {
        Row: {
          content: string
          created_at: string
          deleted_by_recipient: boolean
          deleted_by_sender: boolean
          id: string
          read_at: string | null
          recipient_id: string
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          deleted_by_recipient?: boolean
          deleted_by_sender?: boolean
          id?: string
          read_at?: string | null
          recipient_id: string
          sender_id: string
        }
        Update: {
          content?: string
          created_at?: string
          deleted_by_recipient?: boolean
          deleted_by_sender?: boolean
          id?: string
          read_at?: string | null
          recipient_id?: string
          sender_id?: string
        }
        Relationships: []
      }
      duos: {
        Row: {
          a: string
          b: string
          best: number
          created_at: string
          id: string
          last_day: string | null
          status: string
          streak: number
        }
        ComputedFields: never
        Insert: {
          a: string
          b: string
          best?: number
          created_at?: string
          id?: string
          last_day?: string | null
          status?: string
          streak?: number
        }
        Update: {
          a?: string
          b?: string
          best?: number
          created_at?: string
          id?: string
          last_day?: string | null
          status?: string
          streak?: number
        }
        Relationships: [
          {
            foreignKeyName: "duos_a_fkey"
            columns: ["a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duos_a_fkey"
            columns: ["a"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duos_b_fkey"
            columns: ["b"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "duos_b_fkey"
            columns: ["b"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      equipment: {
        Row: {
          buff_id: string | null
          description: string
          id: string
          is_equipped: boolean
          name: string
          obtained_at: string
          obtained_from: string
          rarity: string
          slot: string
          stat_bonuses: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          buff_id?: string | null
          description?: string
          id?: string
          is_equipped?: boolean
          name: string
          obtained_at?: string
          obtained_from?: string
          rarity?: string
          slot?: string
          stat_bonuses?: NonNullable<Json>
          user_id: string
        }
        Update: {
          buff_id?: string | null
          description?: string
          id?: string
          is_equipped?: boolean
          name?: string
          obtained_at?: string
          obtained_from?: string
          rarity?: string
          slot?: string
          stat_bonuses?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "equipment_buff_id_fkey"
            columns: ["buff_id"]
            isOneToOne: false
            referencedRelation: "buffs"
            referencedColumns: ["id"]
          },
        ]
      }
      era_gifts: {
        Row: {
          claimed: boolean
          created_at: string
          from_id: string
          id: string
          skin: string
          to_id: string
        }
        ComputedFields: never
        Insert: {
          claimed?: boolean
          created_at?: string
          from_id?: string
          id?: string
          skin: string
          to_id: string
        }
        Update: {
          claimed?: boolean
          created_at?: string
          from_id?: string
          id?: string
          skin?: string
          to_id?: string
        }
        Relationships: []
      }
      era_saves: {
        Row: {
          era: number
          state: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          era: number
          state: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          era?: number
          state?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      era_testers: {
        Row: {
          added_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          user_id: string
        }
        Update: {
          added_at?: string
          user_id?: string
        }
        Relationships: []
      }
      feed_replies: {
        Row: {
          content: string
          created_at: string
          display_name: string | null
          id: string
          operator_id: string
          post_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          display_name?: string | null
          id?: string
          operator_id: string
          post_id: string
        }
        Update: {
          content?: string
          created_at?: string
          display_name?: string | null
          id?: string
          operator_id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feed_replies_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "operator_feed"
            referencedColumns: ["id"]
          },
        ]
      }
      forge_balances: {
        Row: {
          balance: number
          lifetime_earned: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          lifetime_earned?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          lifetime_earned?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forge_balances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forge_balances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      forge_transactions: {
        Row: {
          amount: number
          created_at: string
          id: string
          metadata: Json | null
          reason: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          metadata?: Json | null
          reason: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          metadata?: Json | null
          reason?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "forge_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "forge_transactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_goals: {
        Row: {
          created_at: string
          created_by: string
          group_id: string
          id: string
          kind: string
          target: number
          title: string
          total: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          group_id: string
          id?: string
          kind: string
          target: number
          title: string
          total?: number
          unit?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          group_id?: string
          id?: string
          kind?: string
          target?: number
          title?: string
          total?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_goals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_goals_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_invites: {
        Row: {
          created_at: string
          group_id: string
          id: string
          invitee: string
          inviter: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          invitee: string
          inviter: string
          kind: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          invitee?: string
          inviter?: string
          kind?: string
        }
        Relationships: []
      }
      group_links: {
        Row: {
          code: string
          created_by: string
          expires_at: string
          group_id: string
          kind: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_by: string
          expires_at?: string
          group_id: string
          kind: string
        }
        Update: {
          code?: string
          created_by?: string
          expires_at?: string
          group_id?: string
          kind?: string
        }
        Relationships: []
      }
      group_messages: {
        Row: {
          body: string
          created_at: string
          group_id: string
          id: string
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          group_id: string
          id?: string
          kind: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          group_id?: string
          id?: string
          kind?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      guild_members: {
        Row: {
          guild_id: string
          id: string
          joined_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          guild_id: string
          id?: string
          joined_at?: string
          role?: string
          user_id: string
        }
        Update: {
          guild_id?: string
          id?: string
          joined_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "guild_members_guild_id_fkey"
            columns: ["guild_id"]
            isOneToOne: false
            referencedRelation: "guilds"
            referencedColumns: ["id"]
          },
        ]
      }
      guild_quests: {
        Row: {
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string
          description: string | null
          guild_id: string
          id: string
          status: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          guild_id: string
          id?: string
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          guild_id?: string
          id?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      guilds: {
        Row: {
          banner_color: string
          created_at: string
          created_by: string
          description: string
          id: string
          invite_only: boolean
          name: string
          tag: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          banner_color?: string
          created_at?: string
          created_by: string
          description?: string
          id?: string
          invite_only?: boolean
          name: string
          tag?: string
          updated_at?: string
        }
        Update: {
          banner_color?: string
          created_at?: string
          created_by?: string
          description?: string
          id?: string
          invite_only?: boolean
          name?: string
          tag?: string
          updated_at?: string
        }
        Relationships: []
      }
      habit_checks: {
        Row: {
          day: string
          done: boolean
          habit_id: string
          paid: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          done?: boolean
          habit_id: string
          paid?: boolean
          user_id: string
        }
        Update: {
          day?: string
          done?: boolean
          habit_id?: string
          paid?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "habit_checks_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
        ]
      }
      habits: {
        Row: {
          created_at: string
          days: number[]
          id: string
          name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          days?: number[]
          id?: string
          name: string
          user_id: string
        }
        Update: {
          created_at?: string
          days?: number[]
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      health_days: {
        Row: {
          day: string
          steps: number
          updated_at: string
          user_id: string
          workout_minutes: number
        }
        ComputedFields: never
        Insert: {
          day: string
          steps?: number
          updated_at?: string
          user_id: string
          workout_minutes?: number
        }
        Update: {
          day?: string
          steps?: number
          updated_at?: string
          user_id?: string
          workout_minutes?: number
        }
        Relationships: []
      }
      health_goals: {
        Row: {
          kind: string
          target: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          kind: string
          target: number
          user_id: string
        }
        Update: {
          kind?: string
          target?: number
          user_id?: string
        }
        Relationships: []
      }
      health_keys: {
        Row: {
          created_at: string
          key_hash: string
          last_seen_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          key_hash: string
          last_seen_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          key_hash?: string
          last_seen_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      health_logs: {
        Row: {
          created_at: string
          day: string
          id: string
          kind: string
          user_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day: string
          id?: string
          kind: string
          user_id: string
          value: number
        }
        Update: {
          created_at?: string
          day?: string
          id?: string
          kind?: string
          user_id?: string
          value?: number
        }
        Relationships: []
      }
      journal_entries: {
        Row: {
          category: string
          content: string
          created_at: string
          embedding: string | null
          id: string
          importance: string
          tags: string[]
          title: string
          updated_at: string
          user_id: string
          xp_earned: number
        }
        ComputedFields: never
        Insert: {
          category?: string
          content?: string
          created_at?: string
          embedding?: string | null
          id?: string
          importance?: string
          tags?: string[]
          title: string
          updated_at?: string
          user_id: string
          xp_earned?: number
        }
        Update: {
          category?: string
          content?: string
          created_at?: string
          embedding?: string | null
          id?: string
          importance?: string
          tags?: string[]
          title?: string
          updated_at?: string
          user_id?: string
          xp_earned?: number
        }
        Relationships: []
      }
      league_claims: {
        Row: {
          user_id: string
          week: string
        }
        ComputedFields: never
        Insert: {
          user_id: string
          week: string
        }
        Update: {
          user_id?: string
          week?: string
        }
        Relationships: []
      }
      loot_rolls: {
        Row: {
          at: string
          codex: number
          quest_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          codex?: number
          quest_id: string
          user_id: string
        }
        Update: {
          at?: string
          codex?: number
          quest_id?: string
          user_id?: string
        }
        Relationships: []
      }
      media: {
        Row: {
          ai_description: string | null
          created_at: string
          file_name: string
          file_size: number
          file_type: string
          file_url: string
          id: string
          linked_entity_id: string | null
          linked_entity_type: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_description?: string | null
          created_at?: string
          file_name: string
          file_size?: number
          file_type: string
          file_url: string
          id?: string
          linked_entity_id?: string | null
          linked_entity_type?: string | null
          user_id: string
        }
        Update: {
          ai_description?: string | null
          created_at?: string
          file_name?: string
          file_size?: number
          file_type?: string
          file_url?: string
          id?: string
          linked_entity_id?: string | null
          linked_entity_type?: string | null
          user_id?: string
        }
        Relationships: []
      }
      mini_game_scores: {
        Row: {
          created_at: string
          game_id: string
          id: string
          metadata: NonNullable<Json>
          score: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          game_id: string
          id?: string
          metadata?: NonNullable<Json>
          score?: number
          user_id: string
        }
        Update: {
          created_at?: string
          game_id?: string
          id?: string
          metadata?: NonNullable<Json>
          score?: number
          user_id?: string
        }
        Relationships: []
      }
      money_budgets: {
        Row: {
          category: string
          monthly: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          monthly: number
          user_id: string
        }
        Update: {
          category?: string
          monthly?: number
          user_id?: string
        }
        Relationships: []
      }
      money_entries: {
        Row: {
          amount: number
          category: string
          created_at: string
          day: string
          id: string
          note: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          category: string
          created_at?: string
          day: string
          id?: string
          note?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          day?: string
          id?: string
          note?: string | null
          user_id?: string
        }
        Relationships: []
      }
      navi_availability: {
        Row: {
          days: number[]
          slots: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          days?: number[]
          slots?: string[]
          updated_at?: string
          user_id?: string
        }
        Update: {
          days?: number[]
          slots?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      navi_chat_diagnostics: {
        Row: {
          created_at: string
          detail: string | null
          id: string
          stage: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          id?: string
          stage?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          detail?: string | null
          id?: string
          stage?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      navi_cheers: {
        Row: {
          day: string
          from_user: string
          to_user: string
        }
        ComputedFields: never
        Insert: {
          day: string
          from_user: string
          to_user: string
        }
        Update: {
          day?: string
          from_user?: string
          to_user?: string
        }
        Relationships: []
      }
      navi_chips: {
        Row: {
          bonus: number
          created_at: string
          id: string
          kind: string
          source: string
          spar_id: string | null
          used: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bonus: number
          created_at?: string
          id?: string
          kind: string
          source: string
          spar_id?: string | null
          used?: boolean
          user_id: string
        }
        Update: {
          bonus?: number
          created_at?: string
          id?: string
          kind?: string
          source?: string
          spar_id?: string | null
          used?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "navi_chips_spar_id_fkey"
            columns: ["spar_id"]
            isOneToOne: false
            referencedRelation: "navi_spars"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "navi_chips_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "navi_chips_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      navi_companion_messages: {
        Row: {
          content: string
          created_at: string | null
          id: string
          speaker_navi_name: string
          speaker_user_id: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string | null
          id?: string
          speaker_navi_name: string
          speaker_user_id: string
          thread_id: string
        }
        Update: {
          content?: string
          created_at?: string | null
          id?: string
          speaker_navi_name?: string
          speaker_user_id?: string
          thread_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "navi_companion_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "navi_companion_threads"
            referencedColumns: ["id"]
          },
        ]
      }
      navi_companion_threads: {
        Row: {
          context_id: string | null
          context_type: string
          created_at: string | null
          id: string
          last_message_at: string | null
          participant_ids: string[]
        }
        ComputedFields: never
        Insert: {
          context_id?: string | null
          context_type: string
          created_at?: string | null
          id?: string
          last_message_at?: string | null
          participant_ids: string[]
        }
        Update: {
          context_id?: string | null
          context_type?: string
          created_at?: string | null
          id?: string
          last_message_at?: string | null
          participant_ids?: string[]
        }
        Relationships: []
      }
      navi_core_memory: {
        Row: {
          content: string
          created_at: string
          embedding: string | null
          id: string
          importance: number
          memory_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          embedding?: string | null
          id?: string
          importance?: number
          memory_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          embedding?: string | null
          id?: string
          importance?: number
          memory_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      navi_diary: {
        Row: {
          content: string
          created_at: string
          day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          day: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          day?: string
          user_id?: string
        }
        Relationships: []
      }
      navi_events: {
        Row: {
          body: string
          created_at: string
          id: string
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          kind: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          kind?: string
          user_id?: string
        }
        Relationships: []
      }
      navi_hangout_memories: {
        Row: {
          about_ids: string[]
          content: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          about_ids?: string[]
          content: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          about_ids?: string[]
          content?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      navi_lines: {
        Row: {
          lines: NonNullable<Json>
          source: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          lines?: NonNullable<Json>
          source?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          lines?: NonNullable<Json>
          source?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "navi_lines_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "navi_lines_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      navi_message_threads: {
        Row: {
          created_at: string
          deleted_by_recipient: boolean
          deleted_by_sender: boolean
          id: string
          last_message_at: string
          receiver_unread: number
          receiver_user_id: string
          sender_unread: number
          sender_user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_by_recipient?: boolean
          deleted_by_sender?: boolean
          id?: string
          last_message_at?: string
          receiver_unread?: number
          receiver_user_id: string
          sender_unread?: number
          sender_user_id: string
        }
        Update: {
          created_at?: string
          deleted_by_recipient?: boolean
          deleted_by_sender?: boolean
          id?: string
          last_message_at?: string
          receiver_unread?: number
          receiver_user_id?: string
          sender_unread?: number
          sender_user_id?: string
        }
        Relationships: []
      }
      navi_messages: {
        Row: {
          attachment_name: string | null
          attachment_type: string | null
          attachment_url: string | null
          content: string
          created_at: string
          deleted_by_recipient: boolean
          deleted_by_sender: boolean
          id: string
          push_sent_at: string | null
          sender_navi_name: string
          sender_user_id: string
          thread_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_name?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          content: string
          created_at?: string
          deleted_by_recipient?: boolean
          deleted_by_sender?: boolean
          id?: string
          push_sent_at?: string | null
          sender_navi_name?: string
          sender_user_id?: string
          thread_id: string
        }
        Update: {
          attachment_name?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          content?: string
          created_at?: string
          deleted_by_recipient?: boolean
          deleted_by_sender?: boolean
          id?: string
          push_sent_at?: string | null
          sender_navi_name?: string
          sender_user_id?: string
          thread_id?: string
        }
        Relationships: []
      }
      navi_offers: {
        Row: {
          created_at: string
          from_navi: string
          from_user: string | null
          id: string
          kind: string
          party_id: string | null
          routine_id: string | null
          status: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          from_navi?: string
          from_user?: string | null
          id?: string
          kind: string
          party_id?: string | null
          routine_id?: string | null
          status?: string
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          from_navi?: string
          from_user?: string | null
          id?: string
          kind?: string
          party_id?: string | null
          routine_id?: string | null
          status?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "navi_offers_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "navi_offers_routine_id_fkey"
            columns: ["routine_id"]
            isOneToOne: false
            referencedRelation: "navi_routines"
            referencedColumns: ["id"]
          },
        ]
      }
      navi_orders: {
        Row: {
          ask: string
          cadence: string
          created_at: string
          hour: number
          id: string
          last_report: string | null
          last_run: string | null
          next_run: string
          user_id: string
          web: boolean
          weekday: number
        }
        ComputedFields: never
        Insert: {
          ask: string
          cadence: string
          created_at?: string
          hour: number
          id?: string
          last_report?: string | null
          last_run?: string | null
          next_run: string
          user_id: string
          web?: boolean
          weekday?: number
        }
        Update: {
          ask?: string
          cadence?: string
          created_at?: string
          hour?: number
          id?: string
          last_report?: string | null
          last_run?: string | null
          next_run?: string
          user_id?: string
          web?: boolean
          weekday?: number
        }
        Relationships: []
      }
      navi_persona: {
        Row: {
          content: string
          shared: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          shared?: boolean
          updated_at?: string
          user_id?: string
        }
        Update: {
          content?: string
          shared?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      navi_plans: {
        Row: {
          created_at: string
          from_done: boolean
          from_reminder: string | null
          from_user: string
          id: string
          paid: boolean
          starts_at: string
          status: string
          title: string
          to_done: boolean
          to_reminder: string | null
          to_user: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          from_done?: boolean
          from_reminder?: string | null
          from_user: string
          id?: string
          paid?: boolean
          starts_at: string
          status?: string
          title: string
          to_done?: boolean
          to_reminder?: string | null
          to_user: string
        }
        Update: {
          created_at?: string
          from_done?: boolean
          from_reminder?: string | null
          from_user?: string
          id?: string
          paid?: boolean
          starts_at?: string
          status?: string
          title?: string
          to_done?: boolean
          to_reminder?: string | null
          to_user?: string
        }
        Relationships: []
      }
      navi_relations: {
        Row: {
          joke: string
          other_id: string
          talks: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joke?: string
          other_id: string
          talks?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          joke?: string
          other_id?: string
          talks?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      navi_routines: {
        Row: {
          content: string
          created_at: string
          id: string
          learned_from: string | null
          learned_from_navi: string | null
          teachable: boolean
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          learned_from?: string | null
          learned_from_navi?: string | null
          teachable?: boolean
          title: string
          user_id?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          learned_from?: string | null
          learned_from_navi?: string | null
          teachable?: boolean
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      navi_spars: {
        Row: {
          challenger: string
          challenger_base: number
          challenger_score: number
          created_at: string
          ends_at: string | null
          halfway_at: string | null
          hours: number
          id: string
          opponent: string
          opponent_base: number
          opponent_score: number
          quests: Json | null
          starts_at: string | null
          status: string
          winner: string | null
        }
        ComputedFields: never
        Insert: {
          challenger: string
          challenger_base?: number
          challenger_score?: number
          created_at?: string
          ends_at?: string | null
          halfway_at?: string | null
          hours?: number
          id?: string
          opponent: string
          opponent_base?: number
          opponent_score?: number
          quests?: Json | null
          starts_at?: string | null
          status?: string
          winner?: string | null
        }
        Update: {
          challenger?: string
          challenger_base?: number
          challenger_score?: number
          created_at?: string
          ends_at?: string | null
          halfway_at?: string | null
          hours?: number
          id?: string
          opponent?: string
          opponent_base?: number
          opponent_score?: number
          quests?: Json | null
          starts_at?: string | null
          status?: string
          winner?: string | null
        }
        Relationships: []
      }
      navi_style: {
        Row: {
          color: string
          shape: number
          updated_at: string
          user_id: string
          voice_id: string | null
        }
        ComputedFields: never
        Insert: {
          color?: string
          shape?: number
          updated_at?: string
          user_id?: string
          voice_id?: string | null
        }
        Update: {
          color?: string
          shape?: number
          updated_at?: string
          user_id?: string
          voice_id?: string | null
        }
        Relationships: []
      }
      navi_triggers: {
        Row: {
          category: string | null
          created_at: string
          hour: number | null
          id: string
          kind: string
          last_fired: string | null
          threshold: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          hour?: number | null
          id?: string
          kind: string
          last_fired?: string | null
          threshold?: number | null
          user_id: string
        }
        Update: {
          category?: string | null
          created_at?: string
          hour?: number | null
          id?: string
          kind?: string
          last_fired?: string | null
          threshold?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "navi_triggers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "navi_triggers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      navi_voice: {
        Row: {
          locked: boolean
          source: string
          updated_at: string
          user_id: string
          voice: string
        }
        ComputedFields: never
        Insert: {
          locked?: boolean
          source?: string
          updated_at?: string
          user_id: string
          voice: string
        }
        Update: {
          locked?: boolean
          source?: string
          updated_at?: string
          user_id?: string
          voice?: string
        }
        Relationships: [
          {
            foreignKeyName: "navi_voice_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "navi_voice_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      net_run_hits: {
        Row: {
          day: string
          quest_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          quest_id: string
          user_id: string
        }
        Update: {
          day?: string
          quest_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "net_run_hits_quest_id_fkey"
            columns: ["quest_id"]
            isOneToOne: true
            referencedRelation: "quests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "net_run_hits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "net_run_hits_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      net_runs: {
        Row: {
          cleared_at: string | null
          damage: number
          day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cleared_at?: string | null
          damage?: number
          day: string
          user_id: string
        }
        Update: {
          cleared_at?: string | null
          damage?: number
          day?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "net_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "net_runs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          push_sent_at: string | null
          read: boolean
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          push_sent_at?: string | null
          read?: boolean
          title: string
          type?: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          push_sent_at?: string | null
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      oasis_approvals: {
        Row: {
          at: string
          realm_id: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          at?: string
          realm_id: string
          user_id: string
          version: number
        }
        Update: {
          at?: string
          realm_id?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "oasis_approvals_realm_id_fkey"
            columns: ["realm_id"]
            isOneToOne: false
            referencedRelation: "oasis_realms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oasis_approvals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oasis_approvals_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      oasis_calls: {
        Row: {
          at: string
          id: number
          realm_id: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          id?: never
          realm_id: string
        }
        Update: {
          at?: string
          id?: never
          realm_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oasis_calls_realm_id_fkey"
            columns: ["realm_id"]
            isOneToOne: false
            referencedRelation: "oasis_realms"
            referencedColumns: ["id"]
          },
        ]
      }
      oasis_config: {
        Row: {
          mode: string
          one: boolean
        }
        ComputedFields: never
        Insert: {
          mode?: string
          one?: boolean
        }
        Update: {
          mode?: string
          one?: boolean
        }
        Relationships: []
      }
      oasis_designs: {
        Row: {
          created_at: string
          design: NonNullable<Json>
          id: string
          realm_id: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          design: NonNullable<Json>
          id?: string
          realm_id: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          design?: NonNullable<Json>
          id?: string
          realm_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oasis_designs_realm_id_fkey"
            columns: ["realm_id"]
            isOneToOne: false
            referencedRelation: "oasis_realms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oasis_designs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oasis_designs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      oasis_events: {
        Row: {
          at: string
          body: string
          id: number
          realm_id: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          body: string
          id?: never
          realm_id: string
        }
        Update: {
          at?: string
          body?: string
          id?: never
          realm_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oasis_events_realm_id_fkey"
            columns: ["realm_id"]
            isOneToOne: false
            referencedRelation: "oasis_realms"
            referencedColumns: ["id"]
          },
        ]
      }
      oasis_landmarks: {
        Row: {
          design: NonNullable<Json>
          founded_at: string
          id: string
          n: number
          picture: string
          realm_id: string
          talk: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          design: NonNullable<Json>
          founded_at?: string
          id?: string
          n: number
          picture: string
          realm_id: string
          talk?: NonNullable<Json>
        }
        Update: {
          design?: NonNullable<Json>
          founded_at?: string
          id?: string
          n?: number
          picture?: string
          realm_id?: string
          talk?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "oasis_landmarks_realm_id_fkey"
            columns: ["realm_id"]
            isOneToOne: false
            referencedRelation: "oasis_realms"
            referencedColumns: ["id"]
          },
        ]
      }
      oasis_messages: {
        Row: {
          body: string
          created_at: string
          decided_at: string | null
          decision: string
          design: Json | null
          id: string
          realm_id: string
          status: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          decided_at?: string | null
          decision: string
          design?: Json | null
          id?: string
          realm_id: string
          status?: string
          user_id: string
          version?: number
        }
        Update: {
          body?: string
          created_at?: string
          decided_at?: string | null
          decision?: string
          design?: Json | null
          id?: string
          realm_id?: string
          status?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "oasis_messages_realm_id_fkey"
            columns: ["realm_id"]
            isOneToOne: false
            referencedRelation: "oasis_realms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oasis_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oasis_messages_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      oasis_pictures: {
        Row: {
          busy_until: string | null
          realm_id: string
          subject: string
          url: string | null
        }
        ComputedFields: never
        Insert: {
          busy_until?: string | null
          realm_id: string
          subject: string
          url?: string | null
        }
        Update: {
          busy_until?: string | null
          realm_id?: string
          subject?: string
          url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "oasis_pictures_realm_id_fkey"
            columns: ["realm_id"]
            isOneToOne: false
            referencedRelation: "oasis_realms"
            referencedColumns: ["id"]
          },
        ]
      }
      oasis_pioneers: {
        Row: {
          busy_until: string | null
          confirmed_at: string | null
          navi_name: string | null
          note: string | null
          personality: string | null
          realm_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          busy_until?: string | null
          confirmed_at?: string | null
          navi_name?: string | null
          note?: string | null
          personality?: string | null
          realm_id: string
          user_id: string
        }
        Update: {
          busy_until?: string | null
          confirmed_at?: string | null
          navi_name?: string | null
          note?: string | null
          personality?: string | null
          realm_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oasis_pioneers_realm_id_fkey"
            columns: ["realm_id"]
            isOneToOne: false
            referencedRelation: "oasis_realms"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oasis_pioneers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oasis_pioneers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      oasis_realms: {
        Row: {
          created_at: string
          founder: string
          id: string
          name: string
          partner: string
          proposal: Json | null
          proposal_by: string | null
          record: Json | null
          stage: string
          turn: string | null
          turn_limit: number
          version: number
          vetoed: number
          wants_more: string[]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          founder: string
          id?: string
          name?: string
          partner: string
          proposal?: Json | null
          proposal_by?: string | null
          record?: Json | null
          stage?: string
          turn?: string | null
          turn_limit?: number
          version?: number
          vetoed?: number
          wants_more?: string[]
        }
        Update: {
          created_at?: string
          founder?: string
          id?: string
          name?: string
          partner?: string
          proposal?: Json | null
          proposal_by?: string | null
          record?: Json | null
          stage?: string
          turn?: string | null
          turn_limit?: number
          version?: number
          vetoed?: number
          wants_more?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "oasis_realms_founder_fkey"
            columns: ["founder"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oasis_realms_founder_fkey"
            columns: ["founder"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oasis_realms_partner_fkey"
            columns: ["partner"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oasis_realms_partner_fkey"
            columns: ["partner"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      oasis_testers: {
        Row: {
          user_id: string
        }
        ComputedFields: never
        Insert: {
          user_id: string
        }
        Update: {
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "oasis_testers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "oasis_testers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      operator_feed: {
        Row: {
          character_class: string | null
          content: string
          content_type: string
          created_at: string
          display_name: string | null
          id: string
          is_public: boolean
          likes: NonNullable<Json>
          mbti_type: string | null
          metadata: NonNullable<Json>
          navi_name: string | null
          operator_id: string
          operator_level: number | null
        }
        ComputedFields: never
        Insert: {
          character_class?: string | null
          content: string
          content_type: string
          created_at?: string
          display_name?: string | null
          id?: string
          is_public?: boolean
          likes?: NonNullable<Json>
          mbti_type?: string | null
          metadata?: NonNullable<Json>
          navi_name?: string | null
          operator_id: string
          operator_level?: number | null
        }
        Update: {
          character_class?: string | null
          content?: string
          content_type?: string
          created_at?: string
          display_name?: string | null
          id?: string
          is_public?: boolean
          likes?: NonNullable<Json>
          mbti_type?: string | null
          metadata?: NonNullable<Json>
          navi_name?: string | null
          operator_id?: string
          operator_level?: number | null
        }
        Relationships: []
      }
      operator_follows: {
        Row: {
          created_at: string
          follower_id: string
          following_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          following_id: string
          id?: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          following_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "operator_follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operator_follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operator_follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operator_follows_following_id_fkey"
            columns: ["following_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      operator_quest_packs: {
        Row: {
          id: string
          pack_id: string
          purchased_at: string
          stripe_payment_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          pack_id: string
          purchased_at?: string
          stripe_payment_id?: string | null
          user_id: string
        }
        Update: {
          id?: string
          pack_id?: string
          purchased_at?: string
          stripe_payment_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "operator_quest_packs_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "quest_packs"
            referencedColumns: ["id"]
          },
        ]
      }
      parties: {
        Row: {
          created_at: string
          created_by: string
          id: string
          invite_only: boolean
          max_members: number
          name: string
          quest_id: string | null
          status: string
          xp_pool: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          id?: string
          invite_only?: boolean
          max_members?: number
          name?: string
          quest_id?: string | null
          status?: string
          xp_pool?: number
        }
        Update: {
          created_at?: string
          created_by?: string
          id?: string
          invite_only?: boolean
          max_members?: number
          name?: string
          quest_id?: string | null
          status?: string
          xp_pool?: number
        }
        Relationships: [
          {
            foreignKeyName: "parties_quest_id_fkey"
            columns: ["quest_id"]
            isOneToOne: false
            referencedRelation: "quests"
            referencedColumns: ["id"]
          },
        ]
      }
      party_members: {
        Row: {
          id: string
          joined_at: string
          party_id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          joined_at?: string
          party_id: string
          role?: string
          user_id: string
        }
        Update: {
          id?: string
          joined_at?: string
          party_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "party_members_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
        ]
      }
      party_mission_checkins: {
        Row: {
          created_at: string
          mission_id: string
          note: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          mission_id: string
          note?: string
          user_id: string
        }
        Update: {
          created_at?: string
          mission_id?: string
          note?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "party_mission_checkins_mission_id_fkey"
            columns: ["mission_id"]
            isOneToOne: false
            referencedRelation: "party_missions"
            referencedColumns: ["id"]
          },
        ]
      }
      party_missions: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string
          id: string
          party_id: string
          status: string
          title: string
          xp_reward: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string
          id?: string
          party_id: string
          status?: string
          title: string
          xp_reward?: number
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string
          id?: string
          party_id?: string
          status?: string
          title?: string
          xp_reward?: number
        }
        Relationships: [
          {
            foreignKeyName: "party_missions_party_id_fkey"
            columns: ["party_id"]
            isOneToOne: false
            referencedRelation: "parties"
            referencedColumns: ["id"]
          },
        ]
      }
      post_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji?: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          ai_consent_at: string | null
          beta_tester: boolean
          bond_affection: number
          bond_loyalty: number
          bond_trust: number
          cali_coins: number
          character_class: string | null
          codex_points: number
          composio_enabled: boolean
          created_at: string
          current_streak: number
          custom_title: string | null
          daily_message_count: number
          display_name: string | null
          equipped_skin: string
          guild_id: string | null
          has_premium_frame: boolean
          id: string
          last_active: string | null
          last_evolution_tier: number
          last_streak_freeze_milestone: number
          longest_streak: number
          luck: number
          mbti_type: string | null
          message_count_reset_date: string
          navi_level: number
          navi_name: string
          navi_personality: string
          navi_render_mode: string
          notification_settings: NonNullable<Json>
          onboarding_done: boolean
          operator_level: number
          operator_xp: number
          perception: number
          personality_engagement_score: number
          quests_completed: number
          streak_freeze_count: number
          streak_last_date: string | null
          subclass: string | null
          subscription_tier: string
          timezone: string | null
          updated_at: string
          user_navi_description: string | null
          username: string | null
          xp_total: number
        }
        ComputedFields: never
        Insert: {
          ai_consent_at?: string | null
          beta_tester?: boolean
          bond_affection?: number
          bond_loyalty?: number
          bond_trust?: number
          cali_coins?: number
          character_class?: string | null
          codex_points?: number
          composio_enabled?: boolean
          created_at?: string
          current_streak?: number
          custom_title?: string | null
          daily_message_count?: number
          display_name?: string | null
          equipped_skin?: string
          guild_id?: string | null
          has_premium_frame?: boolean
          id: string
          last_active?: string | null
          last_evolution_tier?: number
          last_streak_freeze_milestone?: number
          longest_streak?: number
          luck?: number
          mbti_type?: string | null
          message_count_reset_date?: string
          navi_level?: number
          navi_name?: string
          navi_personality?: string
          navi_render_mode?: string
          notification_settings?: NonNullable<Json>
          onboarding_done?: boolean
          operator_level?: number
          operator_xp?: number
          perception?: number
          personality_engagement_score?: number
          quests_completed?: number
          streak_freeze_count?: number
          streak_last_date?: string | null
          subclass?: string | null
          subscription_tier?: string
          timezone?: string | null
          updated_at?: string
          user_navi_description?: string | null
          username?: string | null
          xp_total?: number
        }
        Update: {
          ai_consent_at?: string | null
          beta_tester?: boolean
          bond_affection?: number
          bond_loyalty?: number
          bond_trust?: number
          cali_coins?: number
          character_class?: string | null
          codex_points?: number
          composio_enabled?: boolean
          created_at?: string
          current_streak?: number
          custom_title?: string | null
          daily_message_count?: number
          display_name?: string | null
          equipped_skin?: string
          guild_id?: string | null
          has_premium_frame?: boolean
          id?: string
          last_active?: string | null
          last_evolution_tier?: number
          last_streak_freeze_milestone?: number
          longest_streak?: number
          luck?: number
          mbti_type?: string | null
          message_count_reset_date?: string
          navi_level?: number
          navi_name?: string
          navi_personality?: string
          navi_render_mode?: string
          notification_settings?: NonNullable<Json>
          onboarding_done?: boolean
          operator_level?: number
          operator_xp?: number
          perception?: number
          personality_engagement_score?: number
          quests_completed?: number
          streak_freeze_count?: number
          streak_last_date?: string | null
          subclass?: string | null
          subscription_tier?: string
          timezone?: string | null
          updated_at?: string
          user_navi_description?: string | null
          username?: string | null
          xp_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "profiles_guild_id_fkey"
            columns: ["guild_id"]
            isOneToOne: false
            referencedRelation: "guilds"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          created_at: string | null
          endpoint: string | null
          id: string
          subscription: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          endpoint?: never
          id?: string
          subscription: NonNullable<Json>
          user_id: string
        }
        Update: {
          created_at?: string | null
          endpoint?: never
          id?: string
          subscription?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      quest_followups: {
        Row: {
          nudged_at: string | null
          quest_id: string
          snoozed_until: string | null
        }
        ComputedFields: never
        Insert: {
          nudged_at?: string | null
          quest_id: string
          snoozed_until?: string | null
        }
        Update: {
          nudged_at?: string | null
          quest_id?: string
          snoozed_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quest_followups_quest_id_fkey"
            columns: ["quest_id"]
            isOneToOne: true
            referencedRelation: "quests"
            referencedColumns: ["id"]
          },
        ]
      }
      quest_packs: {
        Row: {
          category: string
          created_at: string
          description: string | null
          duration_days: number
          forge_price: number
          id: string
          is_active: boolean
          name: string
          quest_count: number
          quest_templates: NonNullable<Json>
          slug: string
          stripe_price_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          duration_days?: number
          forge_price?: number
          id?: string
          is_active?: boolean
          name: string
          quest_count?: number
          quest_templates?: NonNullable<Json>
          slug: string
          stripe_price_id?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          duration_days?: number
          forge_price?: number
          id?: string
          is_active?: boolean
          name?: string
          quest_count?: number
          quest_templates?: NonNullable<Json>
          slug?: string
          stripe_price_id?: string | null
        }
        Relationships: []
      }
      quest_paid: {
        Row: {
          at: string
          quest_id: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          quest_id: string
        }
        Update: {
          at?: string
          quest_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "quest_paid_quest_id_fkey"
            columns: ["quest_id"]
            isOneToOne: true
            referencedRelation: "quests"
            referencedColumns: ["id"]
          },
        ]
      }
      quest_proofs: {
        Row: {
          bonus: number
          comment: string
          created_at: string
          id: string
          image_hash: string
          quest_id: string
          user_id: string
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          bonus?: number
          comment?: string
          created_at?: string
          id?: string
          image_hash: string
          quest_id: string
          user_id: string
          verified?: boolean
        }
        Update: {
          bonus?: number
          comment?: string
          created_at?: string
          id?: string
          image_hash?: string
          quest_id?: string
          user_id?: string
          verified?: boolean
        }
        Relationships: []
      }
      quests: {
        Row: {
          auto_metric: string | null
          auto_target: number | null
          buff_reward_id: string | null
          campaign_id: string | null
          campaign_week: number | null
          completed: boolean
          created_at: string
          debuff_penalty_id: string | null
          description: string | null
          embedding: string | null
          equipment_reward_id: string | null
          id: string
          linked_skill_id: string | null
          loot_description: string
          name: string
          progress: number
          source: string | null
          total: number
          type: string
          updated_at: string
          user_id: string
          xp_reward: number
        }
        ComputedFields: never
        Insert: {
          auto_metric?: string | null
          auto_target?: number | null
          buff_reward_id?: string | null
          campaign_id?: string | null
          campaign_week?: number | null
          completed?: boolean
          created_at?: string
          debuff_penalty_id?: string | null
          description?: string | null
          embedding?: string | null
          equipment_reward_id?: string | null
          id?: string
          linked_skill_id?: string | null
          loot_description?: string
          name: string
          progress?: number
          source?: string | null
          total?: number
          type?: string
          updated_at?: string
          user_id: string
          xp_reward?: number
        }
        Update: {
          auto_metric?: string | null
          auto_target?: number | null
          buff_reward_id?: string | null
          campaign_id?: string | null
          campaign_week?: number | null
          completed?: boolean
          created_at?: string
          debuff_penalty_id?: string | null
          description?: string | null
          embedding?: string | null
          equipment_reward_id?: string | null
          id?: string
          linked_skill_id?: string | null
          loot_description?: string
          name?: string
          progress?: number
          source?: string | null
          total?: number
          type?: string
          updated_at?: string
          user_id?: string
          xp_reward?: number
        }
        Relationships: [
          {
            foreignKeyName: "quests_buff_reward_id_fkey"
            columns: ["buff_reward_id"]
            isOneToOne: false
            referencedRelation: "buffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quests_debuff_penalty_id_fkey"
            columns: ["debuff_penalty_id"]
            isOneToOne: false
            referencedRelation: "buffs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quests_equipment_reward_id_fkey"
            columns: ["equipment_reward_id"]
            isOneToOne: false
            referencedRelation: "equipment"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quests_linked_skill_id_fkey"
            columns: ["linked_skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          },
        ]
      }
      raid_claims: {
        Row: {
          user_id: string
          week: string
        }
        ComputedFields: never
        Insert: {
          user_id: string
          week: string
        }
        Update: {
          user_id?: string
          week?: string
        }
        Relationships: []
      }
      raid_hits: {
        Row: {
          at: string
          power: number
          quest_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          power?: number
          quest_id: string
          user_id: string
        }
        Update: {
          at?: string
          power?: number
          quest_id?: string
          user_id?: string
        }
        Relationships: []
      }
      rank_trials: {
        Row: {
          ends_at: string
          id: string
          quest_id: string | null
          quest_name: string
          rank: number
          started_at: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ends_at?: string
          id?: string
          quest_id?: string | null
          quest_name: string
          rank: number
          started_at?: string
          status?: string
          user_id: string
        }
        Update: {
          ends_at?: string
          id?: string
          quest_id?: string | null
          quest_name?: string
          rank?: number
          started_at?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rank_trials_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rank_trials_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reminders: {
        Row: {
          created_at: string
          due_at: string
          id: string
          repeat: string | null
          sent_at: string | null
          text: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          due_at: string
          id?: string
          repeat?: string | null
          sent_at?: string | null
          text: string
          user_id?: string
        }
        Update: {
          created_at?: string
          due_at?: string
          id?: string
          repeat?: string | null
          sent_at?: string | null
          text?: string
          user_id?: string
        }
        Relationships: []
      }
      reported_content: {
        Row: {
          action_taken: string | null
          content_id: string
          content_type: string
          created_at: string
          id: string
          reason: string | null
          reporter_id: string
          reviewed: boolean
        }
        ComputedFields: never
        Insert: {
          action_taken?: string | null
          content_id: string
          content_type: string
          created_at?: string
          id?: string
          reason?: string | null
          reporter_id: string
          reviewed?: boolean
        }
        Update: {
          action_taken?: string | null
          content_id?: string
          content_type?: string
          created_at?: string
          id?: string
          reason?: string | null
          reporter_id?: string
          reviewed?: boolean
        }
        Relationships: []
      }
      rhythm_log: {
        Row: {
          day: string
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          kind: string
          user_id: string
        }
        Update: {
          day?: string
          kind?: string
          user_id?: string
        }
        Relationships: []
      }
      savings_goals: {
        Row: {
          created_at: string
          id: string
          name: string
          rewarded: boolean
          saved: number
          target: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          rewarded?: boolean
          saved?: number
          target: number
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          rewarded?: boolean
          saved?: number
          target?: number
          user_id?: string
        }
        Relationships: []
      }
      season_progress: {
        Row: {
          baseline_xp: number
          claimed: number[]
          season: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          baseline_xp?: number
          claimed?: number[]
          season: number
          user_id: string
        }
        Update: {
          baseline_xp?: number
          claimed?: number[]
          season?: number
          user_id?: string
        }
        Relationships: []
      }
      skills: {
        Row: {
          category: string
          created_at: string
          description: string
          id: string
          level: number
          max_level: number
          name: string
          updated_at: string
          user_id: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          level?: number
          max_level?: number
          name: string
          updated_at?: string
          user_id: string
          xp?: number
        }
        Update: {
          category?: string
          created_at?: string
          description?: string
          id?: string
          level?: number
          max_level?: number
          name?: string
          updated_at?: string
          user_id?: string
          xp?: number
        }
        Relationships: []
      }
      skin_unlock_conditions: {
        Row: {
          description: string | null
          id: string
          skin_name: string
          unlock_type: string
          unlock_value: number
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          id?: string
          skin_name: string
          unlock_type?: string
          unlock_value?: number
        }
        Update: {
          description?: string | null
          id?: string
          skin_name?: string
          unlock_type?: string
          unlock_value?: number
        }
        Relationships: []
      }
      social_posts: {
        Row: {
          content: string
          created_at: string
          id: string
          post_type: string
          reaction_count: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          post_type?: string
          reaction_count?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          post_type?: string
          reaction_count?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      spar_done: {
        Row: {
          at: string
          idx: number
          spar_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          idx: number
          spar_id: string
          user_id: string
        }
        Update: {
          at?: string
          idx?: number
          spar_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "spar_done_spar_id_fkey"
            columns: ["spar_id"]
            isOneToOne: false
            referencedRelation: "navi_spars"
            referencedColumns: ["id"]
          },
        ]
      }
      spar_lists: {
        Row: {
          quests: NonNullable<Json>
          spar_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          quests: NonNullable<Json>
          spar_id: string
          user_id: string
        }
        Update: {
          quests?: NonNullable<Json>
          spar_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "spar_lists_spar_id_fkey"
            columns: ["spar_id"]
            isOneToOne: false
            referencedRelation: "navi_spars"
            referencedColumns: ["id"]
          },
        ]
      }
      streak_milestones: {
        Row: {
          days: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          days: number
          user_id: string
        }
        Update: {
          days?: number
          user_id?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          cancel_at_period_end: boolean | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          environment: string
          id: string
          pending_tier: string | null
          price_id: string
          product_id: string
          status: string
          stripe_customer_id: string
          stripe_subscription_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          pending_tier?: string | null
          price_id: string
          product_id: string
          status?: string
          stripe_customer_id: string
          stripe_subscription_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string
          id?: string
          pending_tier?: string | null
          price_id?: string
          product_id?: string
          status?: string
          stripe_customer_id?: string
          stripe_subscription_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subskills: {
        Row: {
          created_at: string
          description: string
          id: string
          level: number
          name: string
          skill_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          level?: number
          name: string
          skill_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          level?: number
          name?: string
          skill_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subskills_skill_id_fkey"
            columns: ["skill_id"]
            isOneToOne: false
            referencedRelation: "skills"
            referencedColumns: ["id"]
          },
        ]
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id?: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      user_unlocked_skins: {
        Row: {
          id: string
          skin_name: string
          unlock_source: string
          unlocked_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          skin_name: string
          unlock_source?: string
          unlocked_at?: string
          user_id: string
        }
        Update: {
          id?: string
          skin_name?: string
          unlock_source?: string
          unlocked_at?: string
          user_id?: string
        }
        Relationships: []
      }
      world_builds: {
        Row: {
          built_at: string | null
          created_at: string
          design: Json | null
          id: string
          picture: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          built_at?: string | null
          created_at?: string
          design?: Json | null
          id?: string
          picture?: string | null
          status?: string
          user_id: string
        }
        Update: {
          built_at?: string | null
          created_at?: string
          design?: Json | null
          id?: string
          picture?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_builds_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_builds_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      world_free_builders: {
        Row: {
          user_id: string
        }
        ComputedFields: never
        Insert: {
          user_id: string
        }
        Update: {
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_free_builders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_free_builders_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      world_gifts: {
        Row: {
          day: string
          from_user: string
          to_user: string
        }
        ComputedFields: never
        Insert: {
          day?: string
          from_user: string
          to_user: string
        }
        Update: {
          day?: string
          from_user?: string
          to_user?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_gifts_from_user_fkey"
            columns: ["from_user"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_gifts_from_user_fkey"
            columns: ["from_user"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_gifts_to_user_fkey"
            columns: ["to_user"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_gifts_to_user_fkey"
            columns: ["to_user"]
            isOneToOne: false
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      world_owners: {
        Row: {
          materials: number
          shared: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          materials?: number
          shared?: boolean
          user_id: string
        }
        Update: {
          materials?: number
          shared?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "world_owners_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "world_owners_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "public_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      xp_grants: {
        Row: {
          amount: number
          at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          at?: string
          user_id: string
        }
        Update: {
          amount?: number
          at?: string
          user_id?: string
        }
        Relationships: []
      }
      xp_ledger: {
        Row: {
          day: string
          game_xp: number
          quest_rewards: number
          user_id: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          day: string
          game_xp?: number
          quest_rewards?: number
          user_id: string
          xp?: number
        }
        Update: {
          day?: string
          game_xp?: number
          quest_rewards?: number
          user_id?: string
          xp?: number
        }
        Relationships: []
      }
    }
    Views: {
      public_profiles: {
        Row: {
          bond_affection: number | null
          bond_loyalty: number | null
          bond_trust: number | null
          character_class: string | null
          created_at: string | null
          current_streak: number | null
          custom_title: string | null
          display_name: string | null
          equipped_skin: string | null
          guild_id: string | null
          has_premium_frame: boolean | null
          id: string | null
          last_evolution_tier: number | null
          longest_streak: number | null
          luck: number | null
          mbti_type: string | null
          navi_level: number | null
          navi_name: string | null
          operator_level: number | null
          perception: number | null
          quests_completed: number | null
          subclass: string | null
          subscription_tier: string | null
          updated_at: string | null
          username: string | null
          xp_total: number | null
        }
        ComputedFields: never
        Insert: {
          bond_affection?: number | null
          bond_loyalty?: number | null
          bond_trust?: number | null
          character_class?: string | null
          created_at?: string | null
          current_streak?: number | null
          custom_title?: string | null
          display_name?: string | null
          equipped_skin?: string | null
          guild_id?: string | null
          has_premium_frame?: boolean | null
          id?: string | null
          last_evolution_tier?: number | null
          longest_streak?: number | null
          luck?: number | null
          mbti_type?: string | null
          navi_level?: number | null
          navi_name?: string | null
          operator_level?: number | null
          perception?: number | null
          quests_completed?: number | null
          subclass?: string | null
          subscription_tier?: string | null
          updated_at?: string | null
          username?: string | null
          xp_total?: number | null
        }
        Update: {
          bond_affection?: number | null
          bond_loyalty?: number | null
          bond_trust?: number | null
          character_class?: string | null
          created_at?: string | null
          current_streak?: number | null
          custom_title?: string | null
          display_name?: string | null
          equipped_skin?: string | null
          guild_id?: string | null
          has_premium_frame?: boolean | null
          id?: string | null
          last_evolution_tier?: number | null
          longest_streak?: number | null
          luck?: number | null
          mbti_type?: string | null
          navi_level?: number | null
          navi_name?: string | null
          operator_level?: number | null
          perception?: number | null
          quests_completed?: number | null
          subclass?: string | null
          subscription_tier?: string | null
          updated_at?: string | null
          username?: string | null
          xp_total?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_guild_id_fkey"
            columns: ["guild_id"]
            isOneToOne: false
            referencedRelation: "guilds"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_proof: {
        Args: { p_comment: string; p_proof: string }
        Returns: number
      }
      active_on: {
        Args: { p_day: string; p_tz: string; p_user: string }
        Returns: boolean
      }
      add_group_goal: {
        Args: {
          p_group: string
          p_kind: string
          p_target: number
          p_title: string
          p_unit?: string
        }
        Returns: undefined
      }
      add_habit: {
        Args: { p_days?: number[]; p_name: string }
        Returns: undefined
      }
      add_reminder: {
        Args: { p_text: string; p_user_id?: string; p_when: string }
        Returns: string
      }
      add_repeating_reminder: {
        Args: { p_repeat: string; p_text: string; p_when: string }
        Returns: string
      }
      add_savings_goal: {
        Args: { p_name: string; p_target: number }
        Returns: undefined
      }
      add_to_group_goal: {
        Args: { p_amount: number; p_goal: string }
        Returns: number
      }
      add_to_savings: {
        Args: { p_amount: number; p_name: string }
        Returns: string
      }
      add_trigger: {
        Args: {
          p_category?: string
          p_hour?: number
          p_kind: string
          p_threshold?: number
        }
        Returns: string
      }
      admin_retention: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      another_plan_time: { Args: { p_plan: string }; Returns: string }
      answer_duo: {
        Args: { p_accept: boolean; p_duo: string }
        Returns: undefined
      }
      answer_navi_offer: {
        Args: { p_accept: boolean; p_offer_id: string }
        Returns: string
      }
      answer_plan: {
        Args: { p_accept: boolean; p_plan: string }
        Returns: string
      }
      answer_spar: {
        Args: { p_accept: boolean; p_spar: string }
        Returns: string
      }
      apply_health: {
        Args: { p_key_hash: string; p_minutes: number; p_steps: number }
        Returns: Json
      }
      award_streak_freeze_if_eligible: {
        Args: { _user_id: string }
        Returns: {
          awarded: boolean
          new_freeze_count: number
        }[]
      }
      award_xp: {
        Args: { _amount: number; _user_id?: string }
        Returns: number
      }
      bump_bond: { Args: { _stat: string; _user: string }; Returns: undefined }
      bump_duos: { Args: { p_user: string }; Returns: undefined }
      bump_streak: { Args: { _user: string }; Returns: undefined }
      calendar_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          connected: boolean
          error: string
          synced_at: string
        }[]
      }
      can_join_guild: {
        Args: { _guild_id: string; _role: string; _user_id: string }
        Returns: boolean
      }
      can_join_party: {
        Args: { _party_id: string; _role: string; _user_id: string }
        Returns: boolean
      }
      can_play_eras: { Args: Record<PropertyKey, never>; Returns: boolean }
      cancel_plan: { Args: { p_plan: string }; Returns: undefined }
      capture_activity: {
        Args: { p_name: string; p_note?: string; p_xp: number }
        Returns: number
      }
      challenge_scores: {
        Args: { p_post_id: string }
        Returns: {
          challenged: number
          challenger: number
        }[]
      }
      challenge_stat: {
        Args: { _type: string; _user: string }
        Returns: number
      }
      check_habit: {
        Args: { p_done?: boolean; p_name: string }
        Returns: number
      }
      check_in_party_mission: {
        Args: { p_mission_id: string; p_note?: string }
        Returns: boolean
      }
      cheer_friend: { Args: { p_friend: string }; Returns: string }
      claim_due_orders: {
        Args: { p_limit?: number }
        Returns: {
          ask: string
          cadence: string
          created_at: string
          hour: number
          id: string
          last_report: string | null
          last_run: string | null
          next_run: string
          user_id: string
          web: boolean
          weekday: number
        }[]
        SetofOptions: {
          from: "*"
          to: "navi_orders"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_league: { Args: Record<PropertyKey, never>; Returns: number }
      claim_raid: { Args: { p_group: string }; Returns: number }
      claim_rhythm: {
        Args: Record<PropertyKey, never>
        Returns: {
          kind: string
          user_id: string
        }[]
      }
      claim_season_reward: { Args: { p_tier: number }; Returns: number[] }
      claim_trial: { Args: Record<PropertyKey, never>; Returns: string }
      complete_party_quest: { Args: { p_party_id: string }; Returns: undefined }
      complete_quest: {
        Args: { p_quest_id: string; p_user_id?: string }
        Returns: undefined
      }
      consume_message_credit: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      create_health_key: { Args: Record<PropertyKey, never>; Returns: string }
      create_order: {
        Args: {
          p_ask: string
          p_cadence: string
          p_hour: number
          p_web?: boolean
          p_weekday?: number
        }
        Returns: string
      }
      credit_coins: {
        Args: {
          p_cents: number
          p_coins: number
          p_env: string
          p_intent: string
          p_pack: string
          p_session: string
          p_user: string
        }
        Returns: boolean
      }
      delete_account_data: { Args: { p_user_id: string }; Returns: undefined }
      disband_party: { Args: { p_party_id: string }; Returns: undefined }
      end_duo: { Args: { p_duo: string }; Returns: undefined }
      era_players: {
        Args: Record<PropertyKey, never>
        Returns: {
          level: number
          name: string
          skin: string
          skins: Json
          user_id: string
        }[]
      }
      evening_checkins: { Args: Record<PropertyKey, never>; Returns: undefined }
      finish_challenges: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      finish_party_mission: { Args: { p_mission_id: string }; Returns: number }
      finish_plan: { Args: { p_plan: string }; Returns: string }
      gear_bonus: { Args: { p_stat: string; p_user: string }; Returns: number }
      group_link: { Args: { p_group: string; p_kind: string }; Returns: string }
      group_member_ids: {
        Args: { p_group: string; p_kind: string }
        Returns: string[]
      }
      habit_board: {
        Args: { p_user: string }
        Returns: {
          days: number[]
          done_today: boolean
          due_today: boolean
          id: string
          name: string
          streak: number
        }[]
      }
      has_active_subscription: {
        Args: { check_env?: string; user_uuid: string }
        Returns: boolean
      }
      has_full_navi_access: { Args: { _user_id: string }; Returns: boolean }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      health_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          connected: boolean
          last_seen_at: string
        }[]
      }
      in_group: { Args: { p_group: string; p_kind: string }; Returns: boolean }
      invitable_group: {
        Args: { p_group: string; p_kind: string; p_user: string }
        Returns: string
      }
      invite_duo: { Args: { p_friend: string }; Returns: undefined }
      invite_to_group: {
        Args: { p_group: string; p_kind: string; p_user: string }
        Returns: undefined
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      is_blocked: { Args: { a: string; b: string }; Returns: boolean }
      is_blocked_pair: { Args: { p_other: string }; Returns: boolean }
      is_era_player: { Args: { who: string }; Returns: boolean }
      is_guild_member: {
        Args: { _guild_id: string; _user_id: string }
        Returns: boolean
      }
      is_party_member: {
        Args: { _party_id: string; _user_id: string }
        Returns: boolean
      }
      is_party_visible: {
        Args: { _party_id: string; _user_id: string }
        Returns: boolean
      }
      is_thread_participant: {
        Args: { _thread_id: string; _user_id: string }
        Returns: boolean
      }
      kick_party_member: { Args: { p_member_id: string }; Returns: undefined }
      league_board: { Args: Record<PropertyKey, never>; Returns: Json }
      league_of: { Args: { p_level: number }; Returns: number }
      league_rows: {
        Args: { p_league: number; p_week: string }
        Returns: {
          place: number
          user_id: string
          xp: number
        }[]
      }
      life_insights: { Args: Record<PropertyKey, never>; Returns: string[] }
      life_summary: { Args: { p_user: string }; Returns: string }
      load_chip: { Args: { p_chip: string; p_spar: string }; Returns: string }
      log_ai_tokens: {
        Args: { p_in: number; p_model: string; p_out: number }
        Returns: undefined
      }
      log_client_error: {
        Args: { p_message: string; p_path?: string; p_stack?: string }
        Returns: undefined
      }
      log_health: {
        Args: { p_kind: string; p_value: number }
        Returns: undefined
      }
      log_navi_event: {
        Args: { _body: string; _kind: string; _user: string }
        Returns: undefined
      }
      log_spend: {
        Args: { p_amount: number; p_category: string; p_note?: string }
        Returns: undefined
      }
      luck_of: { Args: { p_user: string }; Returns: number }
      mark_spar_quest: {
        Args: { p_done?: boolean; p_idx: number; p_spar: string }
        Returns: string
      }
      my_circle: {
        Args: Record<PropertyKey, never>
        Returns: {
          display_name: string
          id: string
          navi_name: string
          username: string
        }[]
      }
      my_duos: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          incoming: boolean
          mine: boolean
          name: string
          partner: string
          status: string
          streak: number
          theirs: boolean
        }[]
      }
      my_habits: {
        Args: Record<PropertyKey, never>
        Returns: {
          days: number[]
          done_today: boolean
          due_today: boolean
          id: string
          name: string
          streak: number
        }[]
      }
      my_invites: {
        Args: Record<PropertyKey, never>
        Returns: {
          group_id: string
          group_name: string
          id: string
          inviter_name: string
          kind: string
        }[]
      }
      my_perk: { Args: Record<PropertyKey, never>; Returns: Json }
      navi_briefing: { Args: { p_user: string }; Returns: string }
      navi_circle: { Args: { _uid: string }; Returns: string[] }
      navi_level_from_xp: { Args: { _total_xp: number }; Returns: number }
      navi_speech: {
        Args: { p_ids: string[] }
        Returns: {
          lines: Json
          personality: string
          user_id: string
        }[]
      }
      navi_step_in: { Args: Record<PropertyKey, never>; Returns: undefined }
      navi_world: { Args: Record<PropertyKey, never>; Returns: Json }
      net_run_program: { Args: { p_day: string }; Returns: string }
      net_run_today: { Args: Record<PropertyKey, never>; Returns: Json }
      next_order_run: {
        Args: {
          p_after: string
          p_cadence: string
          p_hour: number
          p_tz: string
          p_weekday: number
        }
        Returns: string
      }
      next_plan_time: {
        Args: { _a: string; _after: string; _b: string }
        Returns: string
      }
      notify_operator: {
        Args: {
          _body: string
          _key: string
          _quiet?: string
          _title: string
          _type: string
          _url: string
          _user: string
        }
        Returns: undefined
      }
      nudge_slipped: { Args: Record<PropertyKey, never>; Returns: undefined }
      oasis_allowed: { Args: { p_user: string }; Returns: boolean }
      oasis_answer: {
        Args: { p_accept: boolean; p_realm: string }
        Returns: undefined
      }
      oasis_approve_beacon: {
        Args: { p_approve: boolean; p_realm: string; p_version: number }
        Returns: undefined
      }
      oasis_begin: {
        Args: { p_caller: string; p_realm: string }
        Returns: Json
      }
      oasis_blocked: { Args: { a: string; b: string }; Returns: boolean }
      oasis_build_next: { Args: { p_realm: string }; Returns: undefined }
      oasis_choose: {
        Args: { p_realm: string; p_subject: string }
        Returns: undefined
      }
      oasis_confirm_personality: {
        Args: { p_realm: string; p_seen: string }
        Returns: undefined
      }
      oasis_continue: { Args: { p_realm: string }; Returns: undefined }
      oasis_decide: {
        Args: { p_approve: boolean; p_id: string }
        Returns: undefined
      }
      oasis_invite: { Args: { p_friend: string }; Returns: string }
      oasis_leave: { Args: { p_realm: string }; Returns: undefined }
      oasis_log: {
        Args: { p_body: string; p_realm: string }
        Returns: undefined
      }
      oasis_mine: {
        Args: { p_realm: string; p_user: string }
        Returns: {
          created_at: string
          founder: string
          id: string
          name: string
          partner: string
          proposal: Json | null
          proposal_by: string | null
          record: Json | null
          stage: string
          turn: string | null
          turn_limit: number
          version: number
          vetoed: number
          wants_more: string[]
        }
        SetofOptions: {
          from: "*"
          to: "oasis_realms"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      oasis_name: { Args: { p_user: string }; Returns: string }
      oasis_note: {
        Args: { p_note: string; p_realm: string }
        Returns: undefined
      }
      oasis_paint_claim: {
        Args: { p_caller: string; p_subject: string }
        Returns: Json
      }
      oasis_paint_save: {
        Args: { p_subject: string; p_url: string }
        Returns: undefined
      }
      oasis_pass: {
        Args: { p_next: string; p_realm: string }
        Returns: undefined
      }
      oasis_retry: { Args: { p_realm: string }; Returns: boolean }
      oasis_save: {
        Args: { p_out: Json; p_realm: string; p_user: string }
        Returns: undefined
      }
      oasis_state: { Args: Record<PropertyKey, never>; Returns: Json }
      oasis_world: { Args: Record<PropertyKey, never>; Returns: Json }
      operator_name: { Args: { _user: string }; Returns: string }
      operator_today: { Args: { _user: string }; Returns: string }
      operator_tz: { Args: { _user: string }; Returns: string }
      order_limits: {
        Args: Record<PropertyKey, never>
        Returns: {
          level: number
          slots: number
          web: boolean
        }[]
      }
      pay_party_mission: { Args: { _mission_id: string }; Returns: number }
      people_to_meet: {
        Args: Record<PropertyKey, never>
        Returns: {
          character_class: string
          display_name: string
          id: string
          navi_name: string
          operator_level: number
        }[]
      }
      perception_of: { Args: { p_user: string }; Returns: number }
      perk_of: { Args: { p_user: string }; Returns: Record<string, unknown> }
      plan_when: { Args: { _at: string; _user: string }; Returns: string }
      propose_plan: {
        Args: { p_friend: string; p_title: string }
        Returns: string
      }
      purchase_quest_pack: { Args: { p_pack_id: string }; Returns: undefined }
      purchase_shop_item: { Args: { p_item_id: string }; Returns: undefined }
      raid_boards: { Args: { p_user: string }; Returns: Json }
      raid_status: { Args: Record<PropertyKey, never>; Returns: Json }
      raid_week: { Args: Record<PropertyKey, never>; Returns: string }
      redeem_group_link: { Args: { p_code: string }; Returns: string }
      refresh_stats: { Args: { p_user: string }; Returns: undefined }
      remove_health_key: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      reschedule_quest: {
        Args: { p_quest: string; p_when: string }
        Returns: undefined
      }
      reset_broken_streaks: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      respond_to_challenge: {
        Args: { p_accept: boolean; p_post_id: string }
        Returns: undefined
      }
      reverse_coins: { Args: { p_intent: string }; Returns: undefined }
      run_triggers: { Args: Record<PropertyKey, never>; Returns: undefined }
      search_navi_memories: {
        Args: {
          match_count?: number
          match_threshold?: number
          p_user_id: string
          query_embedding: string
        }
        Returns: {
          content: string
          importance: number
          memory_type: string
          similarity: number
        }[]
      }
      search_navi_records: {
        Args: {
          p_count?: number
          p_query: string
          p_scope?: string
          p_user_id: string
        }
        Returns: {
          content: string
          created_at: string
          id: string
          kind: string
          similarity: number
          title: string
        }[]
      }
      seed_my_achievements: {
        Args: Record<PropertyKey, never>
        Returns: {
          category: string
          created_at: string
          description: string
          icon: string | null
          id: string
          name: string
          rarity: string
          source: string
          threshold: number | null
          unlocked: boolean
          unlocked_at: string | null
          user_id: string
          xp: number
        }[]
        SetofOptions: {
          from: "*"
          to: "achievements"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      send_due_reminders: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      send_group_message: {
        Args: { p_body: string; p_group: string; p_kind: string }
        Returns: string
      }
      set_budget: {
        Args: { p_category: string; p_monthly: number }
        Returns: undefined
      }
      set_health_goal: {
        Args: { p_kind: string; p_target: number }
        Returns: undefined
      }
      set_navi_voice: { Args: { p_voice: string }; Returns: undefined }
      set_oasis_mode: { Args: { p_mode: string }; Returns: undefined }
      set_spar_lists: {
        Args: { p_challenger: Json; p_opponent: Json; p_spar: string }
        Returns: boolean
      }
      settle_spars: { Args: { _uid?: string }; Returns: undefined }
      slipped_for: {
        Args: { p_user: string }
        Returns: {
          created_at: string
          id: string
          name: string
          type: string
        }[]
      }
      slipped_quests: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          id: string
          name: string
          type: string
        }[]
      }
      slot_ok: { Args: { _at: string; _user: string }; Returns: boolean }
      spar_points: { Args: { p_spar: string; p_user: string }; Returns: number }
      spar_quests: { Args: { p_arena: string }; Returns: Json }
      spar_rivals: { Args: Record<PropertyKey, never>; Returns: Json }
      spar_sheet: { Args: Record<PropertyKey, never>; Returns: Json }
      spar_xp_between: {
        Args: { _from: string; _to: string; _uid: string }
        Returns: number
      }
      start_proof: {
        Args: { p_hash: string; p_quest: string; p_user: string }
        Returns: string
      }
      start_spar: {
        Args: { p_arena?: string; p_hours?: number; p_opponent: string }
        Returns: string
      }
      start_trial: { Args: { p_quest: string }; Returns: undefined }
      thread_is_blocked: { Args: { _thread: string }; Returns: boolean }
      toggle_feed_like: { Args: { p_post_id: string }; Returns: Json }
      trial_status: { Args: Record<PropertyKey, never>; Returns: Json }
      unlock_my_achievements: {
        Args: { p_ids: string[] }
        Returns: {
          category: string
          created_at: string
          description: string
          icon: string | null
          id: string
          name: string
          rarity: string
          source: string
          threshold: number | null
          unlocked: boolean
          unlocked_at: string | null
          user_id: string
          xp: number
        }[]
        SetofOptions: {
          from: "*"
          to: "achievements"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      use_ai: { Args: { p_fn: string; p_user: string }; Returns: boolean }
      world_begin: { Args: { p_user: string }; Returns: Json }
      world_blocker: { Args: { p_user: string }; Returns: string }
      world_build: { Args: { p_id: string }; Returns: undefined }
      world_discard: { Args: { p_id: string }; Returns: undefined }
      world_gift: { Args: { p_user: string }; Returns: undefined }
      world_places: { Args: { p_user: string }; Returns: Json }
      world_rules: { Args: { p_user: string }; Returns: Json }
      world_save: {
        Args: { p_design: Json; p_id: string; p_picture: string }
        Returns: undefined
      }
      world_share: { Args: { p_on: boolean }; Returns: undefined }
      world_state: { Args: Record<PropertyKey, never>; Returns: Json }
      world_visit: { Args: { p_user: string }; Returns: Json }
    }
    Enums: {
      app_role: "owner" | "user" | "admin"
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
      app_role: ["owner", "user", "admin"],
    },
  },
} as const
