CREATE OR REPLACE FUNCTION public.refuse_validated_mia_question(p_evidence_id uuid, p_request_id uuid, p_code text)
 RETURNS TABLE(request_id uuid, state text, result_code text, rendered_text text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  session_owner uuid := (select private.current_session_owner());
begin
  if session_owner is null then
    raise exception 'authenticated session is required' using errcode = '28000';
  end if;
  return query
  select refused.request_id, refused.state, refused.result_code, refused.rendered_text
  from private.refuse_validated_mia_question(
    session_owner,
    p_evidence_id,
    p_request_id,
    p_code
  ) as refused;
end;
$function$

