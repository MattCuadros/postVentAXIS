-- 0025: tipo de documento OFICIO (oficio ordinario de un mandante con informe técnico y registro
-- fotográfico; cada petición se registra como un requerimiento aparte).
alter type public.document_kind add value if not exists 'OFICIO';
