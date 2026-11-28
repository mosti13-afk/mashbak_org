-- One-time setup of an environment's database on Cloud SQL mashbak-pg (see deploy/README.md).
-- Run as the postgres user (cloudsqlsuperuser) through the Cloud SQL Auth Proxy, with psql variables:
--   db_name, owner_user, owner_password, web_user, web_password.
-- mashbak_app is the NOLOGIN group holding every runtime grant (the only role migrations name);
-- web_user is the runtime login (RLS applies); owner_user owns the objects. docs/plans/M1.md decision 3.
-- Roles are created here by postgres (not with gcloud) so postgres holds ADMIN on them (PostgreSQL 16 rule)
-- and can hand the database over; extensions need cloudsqlsuperuser, so postgres creates them too.
\set ON_ERROR_STOP on
select 'create role mashbak_app nologin' where not exists (select from pg_roles where rolname = 'mashbak_app') \gexec
create role :"owner_user" login password :'owner_password';
create role :"web_user" login password :'web_password' in role mashbak_app;
grant :"owner_user" to postgres;
create database :"db_name" owner :"owner_user";
revoke all on database :"db_name" from public;
grant connect, temporary on database :"db_name" to :"web_user", :"owner_user";
\connect :"db_name"
create extension if not exists citext;
create extension if not exists pgcrypto;
