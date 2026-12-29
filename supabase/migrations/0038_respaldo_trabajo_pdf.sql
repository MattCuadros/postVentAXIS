-- 0038: al solicitar la recepción se pueden adjuntar PDF (acta, informe) además de fotos y video.
-- Se guardan como documento del requerimiento. sync_entities y las políticas ya los aceptan: solo falta el tipo.
alter type public.document_kind add value if not exists 'RESPALDO_TRABAJO';
