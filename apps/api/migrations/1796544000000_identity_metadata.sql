CREATE SCHEMA identity;

CREATE TABLE identity.users (
  id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT users_deleted_at_check CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);

CREATE TABLE identity.devices (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  CONSTRAINT devices_user_id_fkey FOREIGN KEY (user_id) REFERENCES identity.users (id)
    ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT devices_deleted_at_check CHECK (deleted_at IS NULL OR deleted_at >= created_at)
);

CREATE INDEX devices_user_id_idx ON identity.devices (user_id);
