export enum roles {
  ADMIN = 'admin',
  CUSTOMER = 'user',
  TRADER = 'trader',
}

export enum OrderStatus {
  PENDING = 'pending',
  PAID = 'paid',
  PROCESSING = 'processing',
  SHIPPED = 'shipped',
  DELIVERED = 'delivered',
  CANCELLED = 'cancelled',
}

export enum PaymentMethod {
  COD = 'cod',
  CARD = 'card',
}

export enum PaymentStatus {
  UNPAID = 'unpaid',
  PAID = 'paid',
  FAILED = 'failed',
  REFUNDED = 'refunded',
}

export enum ProductCondition {
  NEW = 'NewCondition',
  REFURBISHED = 'RefurbishedCondition',
  USED = 'UsedCondition',
}

export enum SeoStatus {
  PENDING = 'pending',
  OPTIMIZED = 'optimized',
  NEEDS_REVIEW = 'needs_review',
  LOCKED = 'locked',
}
