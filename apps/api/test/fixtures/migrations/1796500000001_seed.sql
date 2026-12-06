INSERT INTO public.migration_probe (id, value) VALUES (1, 'synthetic_seed');
DO $$ BEGIN
  IF current_setting('statement_timeout') <> '5s'
    OR current_setting('lock_timeout') <> '2s'
    OR current_setting('idle_in_transaction_session_timeout') <> '5s'
    OR current_setting('client_connection_check_interval') <> '100ms'
  THEN RAISE EXCEPTION 'synthetic_timeout_configuration'; END IF;
END $$;
