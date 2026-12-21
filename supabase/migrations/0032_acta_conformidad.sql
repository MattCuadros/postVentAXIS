-- 0032: el Jefe PostVenta cierra un requerimiento en "Esperando conformidad" adjuntando el acta de
-- conformidad firmada por el propietario (PDF o imagen). Se guarda como documento del requerimiento.
-- sync_entities ya acepta documentos y el cierre del personal de la zona: solo falta el tipo.
alter type public.document_kind add value if not exists 'ACTA_RECEPCION';
