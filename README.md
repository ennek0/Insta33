# insta33

Aplicación React y TypeScript para comparar exportaciones de Instagram en el navegador. Selecciona el ZIP original sin descomprimir para ver primero las cuentas que no te siguen de vuelta. Google Drive es opcional. No necesita contraseña de Instagram.

## Configuración

1. Activa Google Drive API y configura el consentimiento en Google Cloud. Añade usuarios de prueba si corresponde. El alcance restringido drive.readonly puede requerir verificación de Google para uso público.
2. Crea un cliente OAuth de tipo aplicación web y registra los orígenes donde se ejecutará, por ejemplo https://insta33.vercel.app y http://localhost:5173.
3. El ID público de insta33 ya está incluido en google.ts. Para cambiarlo, configura VITE_GOOGLE_CLIENT_ID en Vercel y vuelve a desplegar. Para desarrollo copia .env.example como .env.local y configura el mismo ID. Nunca incluyas el secreto.
4. Usa Node 24, npm ci y npm run dev. Para producción ejecuta npm run build y sirve dist mediante HTTPS.

## Uso

Guarda un ZIP completo de seguidores y seguidos por fecha en Mi unidad/insta33. Usa una única cuenta de Instagram por carpeta. La web analiza los dos ZIP más recientes por fecha de modificación al entrar, al recuperar la visibilidad y cada 30 segundos mientras esté visible. Instagram debe generar cada exportación. Las ausencias pueden deberse también a cambios de nombre, bajas o exportaciones incompletas.

Google concede lectura de todo Drive. El navegador consulta la carpeta indicada y procesa los ZIP localmente. El token está en memoria hasta salir, recargar o caducar. Salir solicita la revocación del permiso. El acceso a los archivos depende de Google, sin sesiones de servidor.

## Pruebas

Con Chromium instalado en /usr/bin/chromium, ejecuta VITE_GOOGLE_CLIENT_ID=test.apps.googleusercontent.com npm run build y npm run preview. En otra terminal ejecuta npm test y node mobile.test.mjs. La prueba móvil simula OAuth y Drive, sin credenciales reales.

## Historial local

Al elegir un ZIP directamente, insta33 guarda en localStorage las últimas listas por cuenta, los cambios más recientes y los recuentos por fecha. Conserva el nombre original del archivo para identificar la cuenta y la fecha. Una exportación anterior se consulta sin sobrescribir el historial. Si el archivo se renombra, se solicita el usuario y se usa la fecha de importación.

Usa el mismo navegador y dispositivo para consultar el último análisis. Cualquier persona que use ese perfil de navegador puede verlo. La opción Borrar historial elimina solo los datos de la cuenta seleccionada. El modo privado, los límites de almacenamiento y el borrado de datos del navegador pueden impedir la conservación. Google Drive sigue comparando por separado sus dos últimos ZIP.

## Perfiles confirmados

La lista y el CSV incluyen únicamente las cuentas ausentes de seguidores y presentes en seguidos que hayas marcado como accesibles tras abrir el enlace. El navegador no puede verificar el resultado de Instagram. La confirmación es manual y puede quedar desactualizada. Se guarda por usuario para ZIP locales identificados y se borra al eliminar el historial. En Drive solo dura durante la consulta.
