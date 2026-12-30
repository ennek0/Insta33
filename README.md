# insta33

Analizador local de exportaciones de Instagram para móvil y escritorio. React, TypeScript, Vite y Tailwind. Despliegue estático en Vercel. No hay un servidor de perfiles.

## Uso

1. Abre el Centro de cuentas desde la guía. Elige la cuenta correcta y exporta al dispositivo solo Seguidores y seguidos, durante todo el periodo, en JSON o HTML.
2. Elige el ZIP original o selecciona todas las partes sueltas de la misma cuenta y fecha en una sola operación. Si el nombre del archivo no identifica la cuenta y la fecha, confírmalas. No combines exportaciones. Los nombres de archivo no acreditan titularidad.
3. Elige el ZIP original o las listas JSON o HTML con Google Picker. Se revisan cambios de los archivos autorizados mientras la pestaña esté visible y la sesión siga activa. Elige todas las partes juntas o de una en una. Confirma la cuenta y la fecha. Si se crean archivos nuevos, vuelve a seleccionarlos. Sin clave de Picker puedes acceder a Drive mediante el selector del dispositivo si Drive está integrado en él.
4. Vuelve a Inicio para ver el último análisis de cada cuenta. El historial conserva recuentos, las listas más recientes y los cambios de la última comparación en localStorage. Los ZIP y tokens no se guardan. Cualquier persona que use ese perfil de navegador puede acceder al historial. Borrar todo elimina los historiales, preferencias y marcas anteriores de insta33. Desconectar solicita revocar la concesión a Google. Cerrar la página o volver a Inicio descarta la sesión en memoria. Para gestionar permisos anteriores visita https://myaccount.google.com/connections.

## Precisión y seguridad

- La diferencia entre seguidos y seguidores incluye las cuentas que figuran en el archivo. No se consulta la disponibilidad de los perfiles. Las marcas de cuenta eliminada no generan enlaces. Se comparan nombres normalizados, no identificadores estables. Una ausencia no demuestra que alguien pulsara Dejar de seguir.
- El lector opera en un worker con límite de 60 segundos, 512 MiB de entrada y 64 MiB totales de listas. Comprueba integridad ZIP, estructura, nombres, numeración y duplicados. No extrae archivos al disco, no ejecuta el HTML y descarta otros contenidos. Los errores no se guardan como listas vacías.
- Si Instagram omite la última parte, limita el intervalo o proporciona listas antiguas sin indicarlo, no es posible demostrar integridad semántica. Contrasta los totales. No mezcles usuarios con el mismo alias reutilizado. Los recuentos anteriores a esta versión no contienen todos los campos.
- Los permisos, la edad y la elegibilidad dependen de la cuenta y el servicio. No se solicitan claves de Instagram, cookies ni privilegios privados. Usa únicamente tus propias exportaciones autorizadas.

## Configuración

Node 24. Ejecuta `npm ci`, `npm run dev` y `npm run build`. En Vercel usa Vite con salida dist. Los encabezados están en vercel.json. Las variables VITE_ son públicas. Nunca incluyas secretos ni tokens.

- Google Cloud requiere una aplicación OAuth web, API de Drive y origen JavaScript autorizado (https://insta33.vercel.app para producción). El identificador público se puede cambiar con VITE_GOOGLE_CLIENT_ID. Revisa audiencia, cuentas de prueba, dominios y política de privacidad antes del uso público.
- Para selección limitada habilita [Google Picker](https://developers.google.com/workspace/drive/picker/guides/web-picker) y configura VITE_GOOGLE_PICKER_KEY como clave de navegador del mismo proyecto restringida a Picker y los orígenes permitidos. Vuelve a desplegar. Sin clave la opción no se ofrece. El permiso drive.file permite leer y modificar archivos autorizados. insta33 solo hace GET. Al conectar busca exportaciones propias ya autorizadas mediante files.list y recupera la última selección de este navegador si coinciden los identificadores y el historial. Si solo encuentra listas sin asociación guardada, pide confirmar la cuenta y la fecha. Los archivos nuevos con otros ID requieren selección.
- Declara solo drive.file en Google Auth Platform. Para retirar permisos anteriores, revoca el acceso en https://myaccount.google.com/connections y vuelve a conectar. [Permisos de Drive](https://developers.google.com/workspace/drive/api/guides/api-specific-auth).

## Portabilidad de Meta

[Export Your Information](https://developers.facebook.com/docs/data-portability) funciona como transferencia iniciada por el usuario hacia un destino autorizado. La [guía de enlaces](https://developers.facebook.com/documentation/data-portability/deep-link-guide) documenta GoogleDrive y frecuencias diaria, semanal, mensual y anual en determinadas combinaciones. La [tabla de secciones](https://developers.facebook.com/documentation/data-portability/deep-link-params) enumera IG_CONTACTS en Conexiones de Instagram. FOLLOWERS y FRIENDS_V2 pertenecen a Facebook. No se ha verificado un par de listas completas de Instagram para transferencias externas, tampoco en la UE. No se debe equiparar la disponibilidad del ZIP local con la transferencia periódica. Las opciones se comprueban en el Centro de cuentas según usuario y destino.

La guía enlaza a EYI mediante meta.ts. El enlace a Google Drive propone Instagram, JSON y todo el periodo y deja al titular seleccionar datos y frecuencia. No inicia una transferencia por sí mismo. Si Meta no permite ambas listas, usa la exportación al dispositivo. El inicio de sesión ordinario de Instagram tampoco resuelve la consulta.

Antes de habilitar insta33 como destino propio, confirmar las dos listas y su formato con Meta. La [guía de alta](https://developers.facebook.com/documentation/data-portability/onboarding-guide) exige registro DTI de nivel 2 para archivos, empresa verificada, aplicación Data Transfer, política pública de privacidad y derechos, seguridad, OAuth 2.0 y preaprobación. Después se necesita implementar el receptor de servidor autorizado por el usuario y el adaptador DTP según la especificación aprobada, validar entregas y revocaciones, superar las pruebas y la revisión final. Solo entonces usar el ID de servicio aprobado en transfer(). No se ha desplegado ningún receptor ficticio ni se han solicitado permisos de Meta. La aplicación actual procesa únicamente archivos.

## Pruebas

- `npm test` ejecuta pruebas de datos y sincronización sin red.
- Con la compilación lista, ejecuta `npm run preview` y en otra terminal `node mobile.test.mjs`. Usa Chromium en /usr/bin/chromium, configurable mediante CHROMIUM. La prueba usa Drive simulado, sin conexiones reales ni datos de producción. Admite rutas locales de ZIP tras el nombre del script para verificar los recuentos sin publicar datos.
