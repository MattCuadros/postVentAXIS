-- 0020: documentos de cierre como enlace al Google Drive de Axis.
-- El sistema de gestión de calidad ordena los archivos en Google Drive (plan empresa de Axis DC); PostventAXIS
-- guarda solo el enlace, sin ocupar Supabase Storage. La subida directa (file_path) se conserva para los
-- documentos ya cargados y como posible función futura. Cada documento es archivo o enlace, nunca ambos.

alter table public.closing_documents
  alter column file_path drop not null,
  add column link_url text check (
    link_url is null or (length(link_url) <= 600 and link_url ~ '^https://(drive|docs)\.google\.com/')
  );

alter table public.closing_documents
  add constraint closing_documents_archivo_o_enlace check ((file_path is null) <> (link_url is null));

create function public.closing_add_link(p_id text, p_project text, p_item text, p_url text, p_name text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare me public.users := public.current_app_user();
begin
  if me.id is null or not public.can_upload_closing(p_project) then return jsonb_build_object('status', 'SIN_PERMISO'); end if;
  if not exists (select 1 from public.closing_items where id = p_item and active) then return jsonb_build_object('status', 'ITEM_INVALIDO'); end if;
  if p_url is null or length(p_url) > 600 or p_url !~ '^https://(drive|docs)\.google\.com/' then return jsonb_build_object('status', 'ENLACE_INVALIDO'); end if;
  if length(trim(coalesce(p_name, ''))) < 2 then return jsonb_build_object('status', 'DATOS_INVALIDOS'); end if;
  insert into public.closing_documents (id, project_id, item_id, file_path, link_url, file_name, size, uploaded_by_id)
  values (p_id, p_project, p_item, null, p_url, left(trim(p_name), 200), 0, me.id);
  delete from public.closing_not_applicable where project_id = p_project and item_id = p_item;
  return jsonb_build_object('status', 'OK');
end $$;

revoke execute on function public.closing_add_link(text, text, text, text, text) from public, anon;
grant execute on function public.closing_add_link(text, text, text, text, text) to authenticated;
