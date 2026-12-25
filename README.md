# FollowCheck

Usa Node 24 y ejecuta `npm ci` y `npm run dev`. Para publicar, ejecuta `npm run build` y sirve el contenido de dist en un alojamiento estático con HTTPS. No se necesita servidor de datos.

Para las pruebas, ejecuta `npm run preview` tras compilar y, en otra terminal, `npm test`. Se requiere Chromium en /usr/bin/chromium y el puerto 4173 disponible.

El nombre de usuario identifica el informe. No se consulta Instagram ni se valida la titularidad. Importa una única exportación completa por análisis. El lector avisa de huecos entre partes numeradas, pero no puede detectar si falta la última parte. Límite por ZIP de 512 MiB y de 128 MiB para las listas descomprimidas en conjunto. Solo se conserva la preferencia del tema al recargar.

En Chrome o Edge de escritorio, introduce tu usuario y elige una carpeta de Google Drive para ordenadores. Guarda un ZIP completo por fecha, sin mezclar cuentas. Se recuerda la carpeta en IndexedDB. El navegador puede pedir renovar el permiso. La sincronización requiere la página abierta y las notificaciones se activan por sesión. La app no solicita exportaciones a Meta.

## Google Drive en móvil y escritorio

1. Activa Google Drive API en Google Cloud. Configura la pantalla de consentimiento y añade los usuarios de prueba.
2. Crea un cliente OAuth de tipo aplicación web. Registra el origen HTTPS donde alojes el proyecto y http://localhost:5173 para desarrollo. Para la vista previa local usa http://localhost:4173.
3. Copia .env.example como .env.local y asigna a VITE_GOOGLE_CLIENT_ID el identificador público terminado en .apps.googleusercontent.com. Nunca incluyas el secreto de cliente. Reinicia Vite o vuelve a compilar.
4. En Mi unidad crea una única carpeta FollowCheck. Guarda allí los ZIP de una sola cuenta de Instagram, uno completo por fecha. Escribe el usuario en la aplicación, abre Sincronizar con Google Drive y elige la cuenta que contiene esa carpeta.
5. La autorización de lectura drive.readonly abarca todo Drive y es restringida. Para distribuir la aplicación pueden exigirse verificación de Google y una política de privacidad. El código consulta la carpeta FollowCheck y procesa los dos ZIP más recientes por fecha de modificación. El token solo se mantiene en memoria. Al recargar o caducar hay que autorizar de nuevo. La revisión se hace cada 30 segundos con la pestaña visible y al volver a ella. Desconectar Google solicita la revocación del acceso.

Sin ID se conservan la carga de archivos y la opción de carpeta local en navegadores compatibles. La aplicación no inicia sesión en Instagram ni obtiene nuevas exportaciones de Meta.

Para probar la interfaz móvil con respuestas simuladas de Google, compila con VITE_GOOGLE_CLIENT_ID=test.apps.googleusercontent.com, ejecuta npm run preview y luego node mobile.test.mjs. Esta prueba no valida permisos de cuentas reales.
