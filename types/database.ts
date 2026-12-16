
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "addresses": {
                  Row: {
                    "city": string,"country": string,"created_at": string,"id": string,"is_default": boolean,"landmark": string | null,"line1": string,"line2": string | null,"name": string,"phone": string,"pincode": string,"state": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "city": string,"country"?: string,"created_at"?: string,"id"?: string,"is_default"?: boolean,"landmark"?: string | null,"line1": string,"line2"?: string | null,"name": string,"phone": string,"pincode": string,"state": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "city"?: string,"country"?: string,"created_at"?: string,"id"?: string,"is_default"?: boolean,"landmark"?: string | null,"line1"?: string,"line2"?: string | null,"name"?: string,"phone"?: string,"pincode"?: string,"state"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_conversations": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"session_key": string | null,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": string,"session_key"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"session_key"?: string | null,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"ai_messages": {
                  Row: {
                    "content": string,"conversation_id": string,"created_at": string,"id": string,"input_tokens": number | null,"output_tokens": number | null,"provider": string | null,"role": string,"tool_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"conversation_id": string,"created_at"?: string,"id"?: string,"input_tokens"?: number | null,"output_tokens"?: number | null,"provider"?: string | null,"role": string,"tool_name"?: string | null
                  }
                  Update: {
                    "content"?: string,"conversation_id"?: string,"created_at"?: string,"id"?: string,"input_tokens"?: number | null,"output_tokens"?: number | null,"provider"?: string | null,"role"?: string,"tool_name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_messages_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "ai_conversations"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_order_verifications": {
                  Row: {
                    "conversation_id": string,"order_id": string,"verified_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "conversation_id": string,"order_id": string,"verified_at"?: string
                  }
                  Update: {
                    "conversation_id"?: string,"order_id"?: string,"verified_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_order_verifications_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "ai_conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_order_verifications_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"created_at": string,"diff": Json | null,"entity": string,"entity_id": string | null,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"created_at"?: string,"diff"?: Json | null,"entity": string,"entity_id"?: string | null,"id"?: never
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"created_at"?: string,"diff"?: Json | null,"entity"?: string,"entity_id"?: string | null,"id"?: never
                  }
                  Relationships: [
                    
                  ]
                },"cart_items": {
                  Row: {
                    "cart_id": string,"created_at": string,"id": string,"quantity": number,"updated_at": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cart_id": string,"created_at"?: string,"id"?: string,"quantity": number,"updated_at"?: string,"variant_id": string
                  }
                  Update: {
                    "cart_id"?: string,"created_at"?: string,"id"?: string,"quantity"?: number,"updated_at"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cart_items_cart_id_fkey"
      columns: ["cart_id"]
isOneToOne: false
      referencedRelation: "carts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cart_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"carts": {
                  Row: {
                    "coupon_code": string | null,"created_at": string,"guest_token_hash": string | null,"id": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "coupon_code"?: string | null,"created_at"?: string,"guest_token_hash"?: string | null,"id"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "coupon_code"?: string | null,"created_at"?: string,"guest_token_hash"?: string | null,"id"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"categories": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"image_path": string | null,"is_sample": boolean,"is_visible": boolean,"name": string,"parent_id": string | null,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"image_path"?: string | null,"is_sample"?: boolean,"is_visible"?: boolean,"name": string,"parent_id"?: string | null,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"image_path"?: string | null,"is_sample"?: boolean,"is_visible"?: boolean,"name"?: string,"parent_id"?: string | null,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "categories_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"collection_products": {
                  Row: {
                    "collection_id": string,"created_at": string,"product_id": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "collection_id": string,"created_at"?: string,"product_id": string,"sort_order"?: number
                  }
                  Update: {
                    "collection_id"?: string,"created_at"?: string,"product_id"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "collection_products_collection_id_fkey"
      columns: ["collection_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "collection_products_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"collections": {
                  Row: {
                    "banner_path": string | null,"created_at": string,"description": string,"id": string,"is_sample": boolean,"is_visible": boolean,"name": string,"seo_description": string | null,"seo_title": string | null,"slug": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "banner_path"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"is_sample"?: boolean,"is_visible"?: boolean,"name": string,"seo_description"?: string | null,"seo_title"?: string | null,"slug": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "banner_path"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"is_sample"?: boolean,"is_visible"?: boolean,"name"?: string,"seo_description"?: string | null,"seo_title"?: string | null,"slug"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"coupon_redemptions": {
                  Row: {
                    "coupon_id": string,"created_at": string,"discount_paise": number,"email": string,"id": string,"order_id": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "coupon_id": string,"created_at"?: string,"discount_paise": number,"email": string,"id"?: string,"order_id": string,"user_id"?: string | null
                  }
                  Update: {
                    "coupon_id"?: string,"created_at"?: string,"discount_paise"?: number,"email"?: string,"id"?: string,"order_id"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "coupon_redemptions_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "coupon_redemptions_order_id_fkey"
      columns: ["order_id"]
isOneToOne: true
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"coupons": {
                  Row: {
                    "code": string,"created_at": string,"description": string | null,"discount_type": Database["public"]['Enums']["discount_type"],"expires_at": string | null,"id": string,"is_active": boolean,"max_discount_paise": number | null,"min_cart_paise": number,"starts_at": string | null,"updated_at": string,"usage_limit_per_customer": number | null,"usage_limit_total": number | null,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"description"?: string | null,"discount_type": Database["public"]['Enums']["discount_type"],"expires_at"?: string | null,"id"?: string,"is_active"?: boolean,"max_discount_paise"?: number | null,"min_cart_paise"?: number,"starts_at"?: string | null,"updated_at"?: string,"usage_limit_per_customer"?: number | null,"usage_limit_total"?: number | null,"value": number
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"description"?: string | null,"discount_type"?: Database["public"]['Enums']["discount_type"],"expires_at"?: string | null,"id"?: string,"is_active"?: boolean,"max_discount_paise"?: number | null,"min_cart_paise"?: number,"starts_at"?: string | null,"updated_at"?: string,"usage_limit_per_customer"?: number | null,"usage_limit_total"?: number | null,"value"?: number
                  }
                  Relationships: [
                    
                  ]
                },"email_outbox": {
                  Row: {
                    "attempts": number,"created_at": string,"id": string,"is_mock": boolean,"kind": string,"last_error": string | null,"next_attempt_at": string,"provider_id": string | null,"recipient": string,"ref_id": string,"sent_at": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"id"?: string,"is_mock"?: boolean,"kind": string,"last_error"?: string | null,"next_attempt_at"?: string,"provider_id"?: string | null,"recipient": string,"ref_id": string,"sent_at"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"id"?: string,"is_mock"?: boolean,"kind"?: string,"last_error"?: string | null,"next_attempt_at"?: string,"provider_id"?: string | null,"recipient"?: string,"ref_id"?: string,"sent_at"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"inventory": {
                  Row: {
                    "low_stock_threshold": number,"on_hand": number,"reserved": number,"updated_at": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "low_stock_threshold"?: number,"on_hand"?: number,"reserved"?: number,"updated_at"?: string,"variant_id": string
                  }
                  Update: {
                    "low_stock_threshold"?: number,"on_hand"?: number,"reserved"?: number,"updated_at"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: true
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"newsletter_subscribers": {
                  Row: {
                    "confirm_token_hash": string | null,"confirmed_at": string | null,"created_at": string,"email": string,"id": string,"source": string | null,"tokens_issued_at": string | null,"unsubscribe_token_hash": string | null,"unsubscribed_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "confirm_token_hash"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"email": string,"id"?: string,"source"?: string | null,"tokens_issued_at"?: string | null,"unsubscribe_token_hash"?: string | null,"unsubscribed_at"?: string | null
                  }
                  Update: {
                    "confirm_token_hash"?: string | null,"confirmed_at"?: string | null,"created_at"?: string,"email"?: string,"id"?: string,"source"?: string | null,"tokens_issued_at"?: string | null,"unsubscribe_token_hash"?: string | null,"unsubscribed_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"order_items": {
                  Row: {
                    "colour": string,"created_at": string,"discount_paise": number,"gst_rate_bp": number,"id": string,"image_path": string | null,"line_total_paise": number,"order_id": string,"product_id": string | null,"product_name": string,"product_slug": string | null,"quantity": number,"size": string,"sku": string,"tax_paise": number,"unit_price_paise": number,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "colour": string,"created_at"?: string,"discount_paise"?: number,"gst_rate_bp"?: number,"id"?: string,"image_path"?: string | null,"line_total_paise": number,"order_id": string,"product_id"?: string | null,"product_name": string,"product_slug"?: string | null,"quantity": number,"size": string,"sku": string,"tax_paise"?: number,"unit_price_paise": number,"variant_id"?: string | null
                  }
                  Update: {
                    "colour"?: string,"created_at"?: string,"discount_paise"?: number,"gst_rate_bp"?: number,"id"?: string,"image_path"?: string | null,"line_total_paise"?: number,"order_id"?: string,"product_id"?: string | null,"product_name"?: string,"product_slug"?: string | null,"quantity"?: number,"size"?: string,"sku"?: string,"tax_paise"?: number,"unit_price_paise"?: number,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "order_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"order_status_history": {
                  Row: {
                    "changed_by": string | null,"created_at": string,"from_status": Database["public"]['Enums']["order_status"] | null,"id": string,"note": string | null,"order_id": string,"to_status": Database["public"]['Enums']["order_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_by"?: string | null,"created_at"?: string,"from_status"?: Database["public"]['Enums']["order_status"] | null,"id"?: string,"note"?: string | null,"order_id": string,"to_status": Database["public"]['Enums']["order_status"]
                  }
                  Update: {
                    "changed_by"?: string | null,"created_at"?: string,"from_status"?: Database["public"]['Enums']["order_status"] | null,"id"?: string,"note"?: string | null,"order_id"?: string,"to_status"?: Database["public"]['Enums']["order_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_status_history_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "access_token_hash": string | null,"billing_address": Json | null,"cancellation_reason": string | null,"cancelled_at": string | null,"checkout_token": string | null,"coupon_code": string | null,"coupon_id": string | null,"created_at": string,"discount_paise": number,"email": string,"gst_rate_bp": number,"id": string,"notes": string | null,"order_number": string,"payment_status": Database["public"]['Enums']["payment_status"],"phone": string,"reservation_expires_at": string | null,"shipping_address": NonNullable<Json>,"shipping_paise": number,"status": Database["public"]['Enums']["order_status"],"stock_state": string,"subtotal_paise": number,"tax_inclusive": boolean,"tax_paise": number,"total_paise": number,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "access_token_hash"?: string | null,"billing_address"?: Json | null,"cancellation_reason"?: string | null,"cancelled_at"?: string | null,"checkout_token"?: string | null,"coupon_code"?: string | null,"coupon_id"?: string | null,"created_at"?: string,"discount_paise"?: number,"email": string,"gst_rate_bp": number,"id"?: string,"notes"?: string | null,"order_number"?: string,"payment_status"?: Database["public"]['Enums']["payment_status"],"phone": string,"reservation_expires_at"?: string | null,"shipping_address": NonNullable<Json>,"shipping_paise"?: number,"status"?: Database["public"]['Enums']["order_status"],"stock_state"?: string,"subtotal_paise": number,"tax_inclusive": boolean,"tax_paise"?: number,"total_paise": number,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "access_token_hash"?: string | null,"billing_address"?: Json | null,"cancellation_reason"?: string | null,"cancelled_at"?: string | null,"checkout_token"?: string | null,"coupon_code"?: string | null,"coupon_id"?: string | null,"created_at"?: string,"discount_paise"?: number,"email"?: string,"gst_rate_bp"?: number,"id"?: string,"notes"?: string | null,"order_number"?: string,"payment_status"?: Database["public"]['Enums']["payment_status"],"phone"?: string,"reservation_expires_at"?: string | null,"shipping_address"?: NonNullable<Json>,"shipping_paise"?: number,"status"?: Database["public"]['Enums']["order_status"],"stock_state"?: string,"subtotal_paise"?: number,"tax_inclusive"?: boolean,"tax_paise"?: number,"total_paise"?: number,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "orders_coupon_id_fkey"
      columns: ["coupon_id"]
isOneToOne: false
      referencedRelation: "coupons"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_events": {
                  Row: {
                    "created_at": string,"error": string | null,"event_type": string,"id": string,"payload": NonNullable<Json>,"payment_id": string | null,"processed_at": string | null,"provider": string,"provider_event_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"error"?: string | null,"event_type": string,"id"?: string,"payload"?: NonNullable<Json>,"payment_id"?: string | null,"processed_at"?: string | null,"provider"?: string,"provider_event_id": string
                  }
                  Update: {
                    "created_at"?: string,"error"?: string | null,"event_type"?: string,"id"?: string,"payload"?: NonNullable<Json>,"payment_id"?: string | null,"processed_at"?: string | null,"provider"?: string,"provider_event_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_events_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_paise": number,"created_at": string,"currency": string,"error_code": string | null,"error_description": string | null,"id": string,"method": string | null,"order_id": string,"provider": string,"provider_order_id": string,"provider_payment_id": string | null,"refund_id": string | null,"refunded_at": string | null,"status": Database["public"]['Enums']["payment_status"],"updated_at": string,"verified_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"created_at"?: string,"currency"?: string,"error_code"?: string | null,"error_description"?: string | null,"id"?: string,"method"?: string | null,"order_id": string,"provider"?: string,"provider_order_id": string,"provider_payment_id"?: string | null,"refund_id"?: string | null,"refunded_at"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"updated_at"?: string,"verified_at"?: string | null
                  }
                  Update: {
                    "amount_paise"?: number,"created_at"?: string,"currency"?: string,"error_code"?: string | null,"error_description"?: string | null,"id"?: string,"method"?: string | null,"order_id"?: string,"provider"?: string,"provider_order_id"?: string,"provider_payment_id"?: string | null,"refund_id"?: string | null,"refunded_at"?: string | null,"status"?: Database["public"]['Enums']["payment_status"],"updated_at"?: string,"verified_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"product_images": {
                  Row: {
                    "alt": string,"colour": string | null,"created_at": string,"height": number | null,"id": string,"is_primary": boolean,"kind": Database["public"]['Enums']["media_kind"],"product_id": string,"sort_order": number,"storage_path": string,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt"?: string,"colour"?: string | null,"created_at"?: string,"height"?: number | null,"id"?: string,"is_primary"?: boolean,"kind"?: Database["public"]['Enums']["media_kind"],"product_id": string,"sort_order"?: number,"storage_path": string,"width"?: number | null
                  }
                  Update: {
                    "alt"?: string,"colour"?: string | null,"created_at"?: string,"height"?: number | null,"id"?: string,"is_primary"?: boolean,"kind"?: Database["public"]['Enums']["media_kind"],"product_id"?: string,"sort_order"?: number,"storage_path"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_images_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"product_variants": {
                  Row: {
                    "colour": string,"colour_hex": string | null,"created_at": string,"id": string,"is_active": boolean,"price_override_paise": number | null,"product_id": string,"size": string,"sku": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "colour": string,"colour_hex"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"price_override_paise"?: number | null,"product_id": string,"size": string,"sku": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "colour"?: string,"colour_hex"?: string | null,"created_at"?: string,"id"?: string,"is_active"?: boolean,"price_override_paise"?: number | null,"product_id"?: string,"size"?: string,"sku"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "care": string | null,"category_id": string | null,"created_at": string,"description": string,"id": string,"is_best_seller": boolean,"is_featured": boolean,"is_new_arrival": boolean,"is_sample": boolean,"material": string | null,"mrp_paise": number | null,"name": string,"price_paise": number | null,"published_at": string | null,"sales_count": number,"search_vector": unknown,"seo_description": string | null,"seo_title": string | null,"sku": string,"slug": string,"status": Database["public"]['Enums']["product_status"],"tags": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "care"?: string | null,"category_id"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"is_best_seller"?: boolean,"is_featured"?: boolean,"is_new_arrival"?: boolean,"is_sample"?: boolean,"material"?: string | null,"mrp_paise"?: number | null,"name": string,"price_paise"?: number | null,"published_at"?: string | null,"sales_count"?: number,"search_vector"?: never,"seo_description"?: string | null,"seo_title"?: string | null,"sku": string,"slug": string,"status"?: Database["public"]['Enums']["product_status"],"tags"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "care"?: string | null,"category_id"?: string | null,"created_at"?: string,"description"?: string,"id"?: string,"is_best_seller"?: boolean,"is_featured"?: boolean,"is_new_arrival"?: boolean,"is_sample"?: boolean,"material"?: string | null,"mrp_paise"?: number | null,"name"?: string,"price_paise"?: number | null,"published_at"?: string | null,"sales_count"?: number,"search_vector"?: never,"seo_description"?: string | null,"seo_title"?: string | null,"sku"?: string,"slug"?: string,"status"?: Database["public"]['Enums']["product_status"],"tags"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "products_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"full_name": string | null,"id": string,"marketing_opt_in": boolean,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"full_name"?: string | null,"id": string,"marketing_opt_in"?: boolean,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"full_name"?: string | null,"id"?: string,"marketing_opt_in"?: boolean,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rate_limits": {
                  Row: {
                    "count": number,"key": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count"?: number,"key": string,"window_start": string
                  }
                  Update: {
                    "count"?: number,"key"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"recently_viewed_products": {
                  Row: {
                    "product_id": string,"user_id": string,"viewed_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "product_id": string,"user_id": string,"viewed_at"?: string
                  }
                  Update: {
                    "product_id"?: string,"user_id"?: string,"viewed_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recently_viewed_products_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"refunds": {
                  Row: {
                    "amount_paise": number,"created_at": string,"created_by": string | null,"id": string,"is_mock": boolean,"order_id": string,"payment_id": string,"processed_at": string | null,"provider": string,"provider_refund_id": string,"reason": string,"recorded_only": boolean,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_mock"?: boolean,"order_id": string,"payment_id": string,"processed_at"?: string | null,"provider": string,"provider_refund_id": string,"reason": string,"recorded_only"?: boolean,"status"?: string
                  }
                  Update: {
                    "amount_paise"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_mock"?: boolean,"order_id"?: string,"payment_id"?: string,"processed_at"?: string | null,"provider"?: string,"provider_refund_id"?: string,"reason"?: string,"recorded_only"?: boolean,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "refunds_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "refunds_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"returns": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"notes": string | null,"order_id": string,"order_item_id": string,"quantity": number,"reason": string,"received_at": string | null,"refund_amount_paise": number | null,"refund_id": string | null,"restocked": boolean,"status": Database["public"]['Enums']["return_status"],"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"notes"?: string | null,"order_id": string,"order_item_id": string,"quantity"?: number,"reason": string,"received_at"?: string | null,"refund_amount_paise"?: number | null,"refund_id"?: string | null,"restocked"?: boolean,"status"?: Database["public"]['Enums']["return_status"],"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"notes"?: string | null,"order_id"?: string,"order_item_id"?: string,"quantity"?: number,"reason"?: string,"received_at"?: string | null,"refund_amount_paise"?: number | null,"refund_id"?: string | null,"restocked"?: boolean,"status"?: Database["public"]['Enums']["return_status"],"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "returns_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "returns_order_item_id_fkey"
      columns: ["order_item_id"]
isOneToOne: false
      referencedRelation: "order_items"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "returns_refund_id_fkey"
      columns: ["refund_id"]
isOneToOne: false
      referencedRelation: "refunds"
      referencedColumns: ["id"]
    }
                  ]
                },"shipment_events": {
                  Row: {
                    "created_at": string,"description": string | null,"id": string,"location": string | null,"occurred_at": string,"shipment_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"location"?: string | null,"occurred_at": string,"shipment_id": string,"status": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"id"?: string,"location"?: string | null,"occurred_at"?: string,"shipment_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shipment_events_shipment_id_fkey"
      columns: ["shipment_id"]
isOneToOne: false
      referencedRelation: "shipments"
      referencedColumns: ["id"]
    }
                  ]
                },"shipments": {
                  Row: {
                    "attention": string | null,"awb": string | null,"courier": string | null,"created_at": string,"delivered_at": string | null,"estimated_delivery": string | null,"id": string,"is_mock": boolean,"last_synced_at": string | null,"order_id": string,"pickup_date": string | null,"provider": string,"provider_shipment_id": string | null,"shipped_at": string | null,"status": Database["public"]['Enums']["shipment_status"],"tracking_url": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attention"?: string | null,"awb"?: string | null,"courier"?: string | null,"created_at"?: string,"delivered_at"?: string | null,"estimated_delivery"?: string | null,"id"?: string,"is_mock"?: boolean,"last_synced_at"?: string | null,"order_id": string,"pickup_date"?: string | null,"provider": string,"provider_shipment_id"?: string | null,"shipped_at"?: string | null,"status"?: Database["public"]['Enums']["shipment_status"],"tracking_url"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "attention"?: string | null,"awb"?: string | null,"courier"?: string | null,"created_at"?: string,"delivered_at"?: string | null,"estimated_delivery"?: string | null,"id"?: string,"is_mock"?: boolean,"last_synced_at"?: string | null,"order_id"?: string,"pickup_date"?: string | null,"provider"?: string,"provider_shipment_id"?: string | null,"shipped_at"?: string | null,"status"?: Database["public"]['Enums']["shipment_status"],"tracking_url"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shipments_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"site_content": {
                  Row: {
                    "created_at": string,"data": NonNullable<Json>,"id": string,"is_published": boolean,"key": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"is_published"?: boolean,"key": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"is_published"?: boolean,"key"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"store_settings": {
                  Row: {
                    "free_shipping_min_paise": number | null,"gst_high_rate_bp": number,"gst_low_rate_bp": number,"gst_threshold_paise": number,"id": boolean,"prices_include_gst": boolean,"return_window_days": number | null,"shipping_fee_paise": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "free_shipping_min_paise"?: number | null,"gst_high_rate_bp"?: number,"gst_low_rate_bp"?: number,"gst_threshold_paise"?: number,"id"?: boolean,"prices_include_gst"?: boolean,"return_window_days"?: number | null,"shipping_fee_paise"?: number,"updated_at"?: string
                  }
                  Update: {
                    "free_shipping_min_paise"?: number | null,"gst_high_rate_bp"?: number,"gst_low_rate_bp"?: number,"gst_threshold_paise"?: number,"id"?: boolean,"prices_include_gst"?: boolean,"return_window_days"?: number | null,"shipping_fee_paise"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"support_messages": {
                  Row: {
                    "author": string,"author_id": string | null,"body": string,"created_at": string,"id": string,"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author": string,"author_id"?: string | null,"body": string,"created_at"?: string,"id"?: string,"ticket_id": string
                  }
                  Update: {
                    "author"?: string,"author_id"?: string | null,"body"?: string,"created_at"?: string,"id"?: string,"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_messages_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "support_tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"support_tickets": {
                  Row: {
                    "category": string,"conversation_id": string | null,"created_at": string,"created_via": string,"description": string,"email": string,"id": string,"last_author": string | null,"last_message_at": string | null,"order_id": string | null,"resolution_notes": string | null,"status": Database["public"]['Enums']["ticket_status"],"subject": string | null,"ticket_number": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"conversation_id"?: string | null,"created_at"?: string,"created_via"?: string,"description": string,"email": string,"id"?: string,"last_author"?: string | null,"last_message_at"?: string | null,"order_id"?: string | null,"resolution_notes"?: string | null,"status"?: Database["public"]['Enums']["ticket_status"],"subject"?: string | null,"ticket_number"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "category"?: string,"conversation_id"?: string | null,"created_at"?: string,"created_via"?: string,"description"?: string,"email"?: string,"id"?: string,"last_author"?: string | null,"last_message_at"?: string | null,"order_id"?: string | null,"resolution_notes"?: string | null,"status"?: Database["public"]['Enums']["ticket_status"],"subject"?: string | null,"ticket_number"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_tickets_conversation_id_fkey"
      columns: ["conversation_id"]
isOneToOne: false
      referencedRelation: "ai_conversations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_tickets_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "created_at": string,"id": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"role"?: Database["public"]['Enums']["app_role"],"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"wishlist_items": {
                  Row: {
                    "created_at": string,"id": string,"product_id": string,"wishlist_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"product_id": string,"wishlist_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"product_id"?: string,"wishlist_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wishlist_items_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "wishlist_items_wishlist_id_fkey"
      columns: ["wishlist_id"]
isOneToOne: false
      referencedRelation: "wishlists"
      referencedColumns: ["id"]
    }
                  ]
                },"wishlists": {
                  Row: {
                    "created_at": string,"id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "admin_arrange_collection":
{ Args: { "p_collection_id": string,"p_product_ids": (string)[] }; Returns: undefined
                           },
"admin_audit_log":
{ Args: { "p_entity"?: string,"p_limit"?: number,"p_offset"?: number,"p_search"?: string }; Returns: {
              "action": string,"actor_email": string,"actor_id": string,"created_at": string,"diff": Json,"entity": string,"entity_id": string,"id": number,"total": number
            }[]
                           },
"admin_coupon_usage":
{ Args: Record<PropertyKey, never>; Returns: {
              "coupon_id": string,"discount_paise": number,"uses": number
            }[]
                           },
"admin_customers":
{ Args: { "p_limit"?: number,"p_offset"?: number,"p_search"?: string,"p_user_id"?: string }; Returns: {
              "created_at": string,"email": string,"full_name": string,"id": string,"last_order_at": string,"last_sign_in_at": string,"orders": number,"phone": string,"role": string,"spent_paise": number,"total": number
            }[]
                           },
"admin_dashboard":
{ Args: { "p_days"?: number }; Returns: Json
                           },
"admin_decide_return":
{ Args: { "p_note"?: string,"p_restock"?: boolean,"p_return_id": string,"p_status": Database["public"]['Enums']["return_status"] }; Returns: Database["public"]['Enums']["return_status"]
                           },
"admin_inventory":
{ Args: { "p_filter"?: string,"p_limit"?: number,"p_offset"?: number,"p_search"?: string }; Returns: {
              "available": number,"colour": string,"is_active": boolean,"low_stock_threshold": number,"on_hand": number,"product_id": string,"product_name": string,"product_status": Database["public"]['Enums']["product_status"],"reserved": number,"size": string,"sku": string,"total": number,"variant_id": string
            }[]
                           },
"admin_record_refund":
{ Args: { "p_amount_paise": number,"p_is_mock"?: boolean,"p_order_id": string,"p_provider_refund_id": string,"p_reason": string,"p_recorded_only"?: boolean,"p_return_ids"?: (string)[] }; Returns: string
                           },
"admin_refund_check":
{ Args: { "p_order_id": string }; Returns: {
              "paid_paise": number,"payment_id": string,"provider": string,"provider_payment_id": string,"refundable_paise": number
            }[]
                           },
"admin_reorder_product_images":
{ Args: { "p_image_ids": (string)[],"p_product_id": string }; Returns: undefined
                           },
"admin_set_primary_image":
{ Args: { "p_image_id": string }; Returns: undefined
                           },
"admin_set_product_status":
{ Args: { "p_product_id": string,"p_status": Database["public"]['Enums']["product_status"] }; Returns: Database["public"]['Enums']["product_status"]
                           },
"admin_set_role":
{ Args: { "p_email": string,"p_grant": boolean,"p_role": Database["public"]['Enums']["app_role"] }; Returns: string
                           },
"admin_team":
{ Args: Record<PropertyKey, never>; Returns: {
              "email": string,"full_name": string,"last_sign_in_at": string,"roles": (string)[],"user_id": string
            }[]
                           },
"apply_shipment_tracking":
{ Args: { "p_courier"?: string,"p_delivered_at"?: string,"p_estimated_delivery"?: string,"p_events"?: Json,"p_shipment_id": string,"p_status"?: Database["public"]['Enums']["shipment_status"],"p_tracking_url"?: string }; Returns: Database["public"]['Enums']["shipment_status"]
                           },
"begin_payment_event":
{ Args: { "p_event_id": string,"p_event_type": string,"p_payload": Json,"p_provider": string }; Returns: string
                           },
"cart_add_item":
{ Args: { "p_cart_id": string,"p_quantity": number,"p_variant_id": string }; Returns: number
                           },
"cart_variant_details":
{ Args: { "p_variant_ids": (string)[] }; Returns: {
              "available": number,"colour": string,"image_alt": string,"image_path": string,"is_sample": boolean,"mrp_paise": number,"product_id": string,"product_name": string,"product_slug": string,"size": string,"unit_price_paise": number,"variant_id": string
            }[]
                           },
"catalogue_facets":
{ Args: { "p_collection"?: string }; Returns: Json
                           },
"claim_emails":
{ Args: { "p_limit"?: number }; Returns: {
              "attempts": number,
"created_at": string,
"id": string,
"is_mock": boolean,
"kind": string,
"last_error": string | null,
"next_attempt_at": string,
"provider_id": string | null,
"recipient": string,
"ref_id": string,
"sent_at": string | null,
"status": string,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "email_outbox"
        isOneToOne: false
        isSetofReturn: true
      } },
"confirm_order_payment":
{ Args: { "p_amount_paise": number,"p_method"?: string,"p_provider_order_id": string,"p_provider_payment_id": string }; Returns: string
                           },
"coupon_uses":
{ Args: { "p_coupon_id": string,"p_email"?: string,"p_user_id"?: string }; Returns: {
              "customer_uses": number,"total_uses": number
            }[]
                           },
"create_order":
{ Args: { "p_checkout_token": string,"p_coupon_code"?: string,"p_discount_paise": number,"p_email": string,"p_gst_rate_bp": number,"p_items": Json,"p_phone": string,"p_reservation_minutes"?: number,"p_shipping_address": Json,"p_shipping_paise": number,"p_subtotal_paise": number,"p_tax_inclusive": boolean,"p_tax_paise": number,"p_total_paise": number,"p_user_id": string }; Returns: {
              "created": boolean,"order_id": string,"order_number": string
            }[]
                           },
"enqueue_email":
{ Args: { "p_kind": string,"p_recipient": string,"p_ref_id": string,"p_resend_after"?: string }; Returns: boolean
                           },
"evaluate_coupon":
{ Args: { "p_code": string,"p_email"?: string,"p_subtotal_paise": number,"p_user_id"?: string }; Returns: {
              "code": string,"coupon_id": string,"discount_paise": number,"error": string,"min_cart_paise": number
            }[]
                           },
"finish_email":
{ Args: { "p_error"?: string,"p_id": string,"p_is_mock"?: boolean,"p_provider_id"?: string,"p_result": string }; Returns: undefined
                           },
"finish_payment_event":
{ Args: { "p_error": string,"p_event_id": string,"p_processed": boolean,"p_provider_order_id": string }; Returns: undefined
                           },
"get_variant_availability":
{ Args: { "p_product_ids": (string)[] }; Returns: {
              "available": number,"product_id": string,"variant_id": string
            }[]
                           },
"has_role":
{ Args: { "check_role": Database["public"]['Enums']["app_role"] }; Returns: boolean
                           },
"immutable_array_to_string":
{ Args: { "arr": (string)[],"sep": string }; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_staff":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"log_admin_action":
{ Args: { "p_action": string,"p_diff"?: Json,"p_entity": string,"p_entity_id"?: string }; Returns: number
                           },
"mark_payment_refund":
{ Args: { "p_provider_order_id": string,"p_refund_id": string }; Returns: undefined
                           },
"mark_payment_refunded":
{ Args: { "p_refund_id": string }; Returns: undefined
                           },
"merge_carts":
{ Args: { "p_from": string,"p_to": string }; Returns: undefined
                           },
"newsletter_confirm":
{ Args: { "p_token_hash": string }; Returns: string
                           },
"newsletter_signup":
{ Args: { "p_email": string,"p_source": string }; Returns: string
                           },
"newsletter_unsubscribe":
{ Args: { "p_token_hash": string }; Returns: string
                           },
"next_order_number":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"next_ticket_number":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"order_delivered_at":
{ Args: { "p_order_id": string }; Returns: string
                           },
"order_transition_allowed":
{ Args: { "from_status": Database["public"]['Enums']["order_status"],"to_status": Database["public"]['Enums']["order_status"] }; Returns: boolean
                           },
"payments_to_reconcile":
{ Args: { "p_limit"?: number,"p_older_than_minutes"?: number }; Returns: {
              "order_number": string,"provider": string,"provider_order_id": string
            }[]
                           },
"purge_ai_conversations":
{ Args: { "p_days": number }; Returns: number
                           },
"purge_stale_guest_carts":
{ Args: { "p_days"?: number }; Returns: number
                           },
"rate_limit_hit":
{ Args: { "p_key": string,"p_max": number,"p_window_seconds": number }; Returns: boolean
                           },
"record_payment_failure":
{ Args: { "p_error_code": string,"p_error_description": string,"p_provider_order_id": string,"p_provider_payment_id": string }; Returns: undefined
                           },
"related_products":
{ Args: { "p_limit"?: number,"p_product_id": string }; Returns: {
              "id": string
            }[]
                           },
"release_expired_reservations":
{ Args: { "p_limit"?: number }; Returns: number
                           },
"release_order_reservation":
{ Args: { "p_order_id": string,"p_reason": string }; Returns: boolean
                           },
"request_return":
{ Args: { "p_items": Json,"p_order_id": string,"p_reason": string }; Returns: number
                           },
"search_products":
{ Args: { "p_categories"?: (string)[],"p_collection"?: string,"p_colours"?: (string)[],"p_flag"?: string,"p_in_stock_only"?: boolean,"p_limit"?: number,"p_max_price"?: number,"p_min_price"?: number,"p_offset"?: number,"p_search"?: string,"p_sizes"?: (string)[],"p_sort"?: string }; Returns: {
              "id": string,"total": number
            }[]
                           },
"settle_order_returns":
{ Args: { "p_note"?: string,"p_order_id": string }; Returns: undefined
                           },
"shipment_status_rank":
{ Args: { "s": Database["public"]['Enums']["shipment_status"] }; Returns: number
                           },
"ticket_customer_reply":
{ Args: { "p_body": string,"p_ticket_id": string,"p_user_id": string }; Returns: string
                           },
"ticket_staff_reply":
{ Args: { "p_body": string,"p_status"?: Database["public"]['Enums']["ticket_status"],"p_ticket_id": string }; Returns: string
                           },
"transition_order_status":
{ Args: { "p_note"?: string,"p_order_id": string,"p_status": Database["public"]['Enums']["order_status"] }; Returns: Database["public"]['Enums']["order_status"]
                           },
"verify_order_contact":
{ Args: { "p_contact": string,"p_order_number": string }; Returns: string
                           }
          }
          Enums: {
            "app_role": "admin"|"staff","discount_type": "percent"|"fixed","media_kind": "image"|"video","order_status": "pending_payment"|"payment_failed"|"confirmed"|"processing"|"packed"|"shipped"|"out_for_delivery"|"delivered"|"cancelled"|"return_requested"|"returned"|"refund_initiated"|"refunded","payment_status": "created"|"authorized"|"captured"|"failed"|"refund_pending"|"refunded"|"partially_refunded","product_status": "draft"|"active"|"archived","return_status": "requested"|"approved"|"rejected"|"received"|"refunded"|"cancelled","shipment_status": "pending"|"created"|"pickup_scheduled"|"picked_up"|"in_transit"|"out_for_delivery"|"delivered"|"failed_delivery"|"rto_initiated"|"rto_delivered"|"cancelled","ticket_status": "open"|"pending_customer"|"in_progress"|"resolved"|"closed"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_role": ["admin", "staff"],"discount_type": ["percent", "fixed"],"media_kind": ["image", "video"],"order_status": ["pending_payment", "payment_failed", "confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered", "cancelled", "return_requested", "returned", "refund_initiated", "refunded"],"payment_status": ["created", "authorized", "captured", "failed", "refund_pending", "refunded", "partially_refunded"],"product_status": ["draft", "active", "archived"],"return_status": ["requested", "approved", "rejected", "received", "refunded", "cancelled"],"shipment_status": ["pending", "created", "pickup_scheduled", "picked_up", "in_transit", "out_for_delivery", "delivered", "failed_delivery", "rto_initiated", "rto_delivered", "cancelled"],"ticket_status": ["open", "pending_customer", "in_progress", "resolved", "closed"]
          }
        }
} as const
