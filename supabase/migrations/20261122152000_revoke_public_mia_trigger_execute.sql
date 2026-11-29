-- Public execute on these trigger functions was granted by the evidence
-- owner. Only that role can revoke it.

grant mediaiq_evidence_owner to current_user with set true, inherit false;
set role mediaiq_evidence_owner;

revoke all on function private.campaign_evidence_source_immutable() from public;
revoke all on function private.mia_request_transition_guard() from public;

reset role;
revoke set option for mediaiq_evidence_owner from current_user;
