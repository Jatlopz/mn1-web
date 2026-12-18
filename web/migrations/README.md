# Historial compartido de reportes de planta

La migración `20261218_production_report_history.sql` crea registros inmutables en Supabase. Las funciones RPC validan al supervisor autenticado, registran su identidad desde la sesión y permiten leer el historial de su equipo desde otro dispositivo. La tabla no concede acceso directo al cliente.

Aplicada al proyecto Supabase `wnfqqqorktjiruxlzvlr` el 18/12/2026. Se verificó en una transacción de prueba que un supervisor publica y otro puede consultar el reporte; la transacción se revirtió.

Reversión: volver a la versión web anterior sin eliminar la tabla. Así se conservan los reportes ya publicados para una corrección posterior. Una eliminación de esquema y datos exigiría una decisión aparte.
