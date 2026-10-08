-- Migration: identity_webhook_events
-- Records inbound identity provider webhook events for idempotency and audit tracking.

CREATE TABLE IF NOT EXISTS public.identity_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id TEXT NOT NULL UNIQUE,
  provider TEXT NOT NULL DEFAULT 'persona',
  event_name TEXT NOT NULL,
  inquiry_id TEXT,
  user_id TEXT,
  status TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_identity_webhook_events_event_id ON public.identity_webhook_events(event_id);
CREATE INDEX IF NOT EXISTS idx_identity_webhook_events_inquiry_id ON public.identity_webhook_events(inquiry_id);

ALTER TABLE public.identity_webhook_events ENABLE ROW LEVEL SECURITY;
