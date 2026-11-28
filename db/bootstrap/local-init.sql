-- Local roles and databases; runs once when the Docker volume is created.
-- mashbak_app is a NOLOGIN group that holds every runtime grant (the only role migrations name);
-- mashbak_web is the runtime login (RLS applies), mashbak_owner owns the objects. See docs/plans/M1.md decision 3.
create role mashbak_app nologin;
create role mashbak_owner login password 'mashbak_owner';
create role mashbak_web login password 'mashbak_web' in role mashbak_app;
create database mashbak owner mashbak_owner;
create database mashbak_test owner mashbak_owner;
create database mashbak_e2e owner mashbak_owner;
revoke all on database mashbak, mashbak_test, mashbak_e2e from public;
grant connect, temporary on database mashbak, mashbak_test, mashbak_e2e to mashbak_web, mashbak_owner;
-- Parallel integration runs (docs/plans/M2.md decision 17): workstream B uses mashbak_test_b, A2 uses mashbak_test_a2, A3 uses mashbak_test_a3 (M3).
-- Existing volumes: run the lines below once with docker exec mashbak_db psql -U postgres.
create database mashbak_test_b owner mashbak_owner;
create database mashbak_test_a2 owner mashbak_owner;
revoke all on database mashbak_test_b, mashbak_test_a2 from public;
grant connect, temporary on database mashbak_test_b, mashbak_test_a2 to mashbak_web, mashbak_owner;
-- M3 (docs/plans/M3.md decision 17): workstream A3 uses mashbak_test_a3. Existing volumes: run once with docker exec mashbak_db psql -U postgres.
create database mashbak_test_a3 owner mashbak_owner;
revoke all on database mashbak_test_a3 from public;
grant connect, temporary on database mashbak_test_a3 to mashbak_web, mashbak_owner;
