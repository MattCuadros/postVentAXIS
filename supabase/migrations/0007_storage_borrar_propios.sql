-- Quien subió un archivo puede borrarlo (descartar un adjunto antes de enviarlo, o limpiar pruebas).
create policy postventa_delete_own on storage.objects for delete to authenticated
using (bucket_id = 'postventa' and owner_id = (select auth.uid())::text);
