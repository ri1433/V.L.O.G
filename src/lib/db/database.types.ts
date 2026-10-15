/** Schema-aligned API types for 20261008000000_foundation.sql. */
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: { user_id: string; display_name: string | null; created_at: string; updated_at: string };
        Insert: { user_id: string; display_name?: string | null; created_at?: string; updated_at?: string };
        Update: { display_name?: string | null };
        Relationships: [];
      };
      prompts: {
        Row: {
          id: string; slug: string; category: string; prompt_text: string;
          is_active: boolean; display_order: number; created_at: string; updated_at: string;
        };
        Insert: {
          id?: string; slug: string; category: string; prompt_text: string;
          is_active?: boolean; display_order?: number; created_at?: string; updated_at?: string;
        };
        Update: {
          slug?: string; category?: string; prompt_text?: string; is_active?: boolean; display_order?: number;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
