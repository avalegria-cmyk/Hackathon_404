## ¿Qué cambia?

<!-- Módulo y resumen corto del cambio -->

## Checklist de seguridad (OWASP)

- [ ] No subo contraseñas, tokens ni API keys (usar variables de entorno / `.env` fuera del repo)
- [ ] Valido y limpio los datos que llegan del usuario (formularios, reportes, parámetros)
- [ ] Las consultas a la base de datos usan parámetros, nunca texto concatenado
- [ ] Las rutas que lo requieren piden inicio de sesión (OAuth) y verifican permisos
- [ ] No muestro errores internos ni datos sensibles al usuario
- [ ] Las dependencias nuevas son necesarias y están actualizadas
