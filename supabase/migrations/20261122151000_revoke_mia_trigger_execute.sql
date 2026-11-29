-- Trigger functions are invoked by the evidence owner. They are not
-- part of the writer API.
-- PostgreSQL 17 requires SET to act as the owner. Only that option is removed.

grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

revoke all on function private.campaign_evidence_source_immutable()
  from public, anon, authenticated, service_role, mediaiq_evidence_writer,
    mediaiq_security_owner, mediaiq_security_writer, mediaiq_security_maintainer, mediaiq_security_operator;

revoke all on function private.mia_request_transition_guard()
  from public, anon, authenticated, service_role, mediaiq_evidence_writer,
    mediaiq_security_owner, mediaiq_security_writer, mediaiq_security_maintainer, mediaiq_security_operator;

reset role;
revoke set option for mediaiq_evidence_owner from current_user;
