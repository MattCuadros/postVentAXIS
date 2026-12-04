-- Prevención: el teléfono propio solo cambia con el código enviado al correo registrado
-- (/api/verification/confirm, con la clave de servidor). Se elimina el cambio directo.
drop function public.update_my_phone(text);
update public.app_settings set value = 'true', updated_at = now() where key = 'phone_verification_required';
