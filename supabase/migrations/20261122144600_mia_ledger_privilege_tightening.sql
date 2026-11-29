-- Table ownership grants every privilege. Remove the ones the lifecycle
-- must not have: usage rows cannot be deleted, and the approval table
-- cannot be written by the evidence owner.
-- PostgreSQL 17 requires SET to act as the owner. Only that option is removed.

grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

revoke delete, truncate, references, trigger
  on table private.mia_usage
  from mediaiq_evidence_owner;

revoke insert, update, delete, truncate, references, trigger
  on table private.mia_approved_provider
  from mediaiq_evidence_owner;

reset role;
revoke set option for mediaiq_evidence_owner from current_user;
