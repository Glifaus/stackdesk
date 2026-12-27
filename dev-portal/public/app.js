const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const projectsEl = $('#projects');
const summaryEl = $('#summary');
const systemPanel = $('#system-panel');
const attentionRail = $('#attention-rail');
const mainEl = $('main');
const navButtons = $$('[data-view-target]');
const viewPanels = $$('[data-view-panel]');
const projectCountEl = $('#project-count');
const projectSearchInput = $('#project-search');
const projectStateFilter = $('#project-state-filter');
const projectRecipeFilter = $('#project-recipe-filter');
const projectAttentionFilter = $('#project-attention-filter');
const projectFilterPanel = $('#project-filter-panel');
const projectFilterSummary = $('#project-filter-summary');
const projectViewToggle = $('#project-view-toggle');
const statusLineEl = $('#status-line');
const refreshMeter = $('#refresh-meter');
const scanForm = $('#scan-form');
const scanActions = $('#scan-actions');
const scanResult = $('#scan-result');
const detailDialog = $('#detail-dialog');
const detailKicker = $('#detail-kicker');
const detailTitle = $('#detail-title');
const detailSubtitle = $('#detail-subtitle');
const detailBody = $('#detail-body');
const toastsEl = $('#toasts');
const sessionButton = $('#session-lock');
const sessionDialog = $('#session-dialog');
const sessionTitle = $('#session-title');
const sessionCopy = $('#session-copy');
const sessionMeta = $('#session-meta');
const sessionLogoutButton = $('#session-logout');
const authDialog = $('#auth-dialog');
const authForm = $('#auth-form');
const authTitle = $('#auth-title');
const authCopy = $('#auth-copy');
const authUsername = $('#auth-username');
const authPassword = $('#auth-password');
const authSubmit = $('#auth-submit');
const authCancel = $('#auth-cancel');
const folderDialog = $('#folder-dialog');
const folderBody = $('#folder-body');
const folderSubtitle = $('#folder-subtitle');
const scanPathInput = $('#scan-path');
const languageSwitch = $('#language-switch');

const WRITE_TOKEN_STORAGE_KEY = 'stackdesk.writeToken';
const LANGUAGE_STORAGE_KEY = 'stackdesk.language';
const SUPPORTED_LANGUAGES = new Set(['en', 'es']);
const originalTextNodes = new WeakMap();
const originalAttributes = new WeakMap();

const COPY = {
  en: {
    'Idioma': 'Language',
    'Admin local de stacks': 'Local stack admin',
    'Inventario local de Docker Compose y Traefik.': 'Local Docker Compose and Traefik inventory.',
    'Entrar': 'Sign in',
    'Crear admin': 'Create admin',
    'Glosario': 'Glossary',
    'Pausar': 'Pause',
    'Reanudar': 'Resume',
    'Actualizar': 'Refresh',
    'Ajustes': 'Settings',
    'Registrar carpeta': 'Register folder',
    'Escanea un proyecto Compose y prepara su modo Traefik o localhost.': 'Scan a Compose project and prepare Traefik or localhost mode.',
    'Pega una ruta o elige carpeta': 'Paste a path or choose a folder',
    'Ruta del proyecto': 'Project path',
    'Elegir carpeta': 'Choose folder',
    'Escanear': 'Scan',
    'Limpiar': 'Clear',
    'Proyectos': 'Projects',
    'Cargando inventario.': 'Loading inventory.',
    'Detalle': 'Detail',
    'Proyecto': 'Project',
    'Cerrar': 'Close',
    'Sesión': 'Session',
    'Sesión local': 'Local session',
    'Usuario local activo.': 'Local user active.',
    'Cuenta local': 'Local account',
    'Token local': 'Local token',
    'Token activo en esta pestaña.': 'Token active in this tab.',
    'Cerrar sesión': 'Sign out',
    'Bloquear token': 'Lock token',
    'Tipo': 'Type',
    'Login local': 'Local login',
    'Entrar en StackDesk': 'Sign in to StackDesk',
    'Crear admin local': 'Create local admin',
    'Usa tu usuario local. El token queda como acceso de emergencia para admins.': 'Use your local user. The token remains as emergency admin access.',
    'Usa un usuario local. El token de emergencia sigue disponible para recuperacion o automatizaciones.': 'Use a local user. The emergency token remains available for recovery or automation.',
    'No hay usuarios locales. Crea el primer admin para operar StackDesk con login normal.': 'No local users exist. Create the first admin to operate StackDesk with a normal login.',
    'No hay usuarios locales. Por seguridad, StackDesk pedira el token admin local antes de crear el primer admin.': 'No local users exist. For security, StackDesk will ask for the local admin token before creating the first admin.',
    'Usuario': 'User',
    'Rol': 'Role',
    'Password': 'Password',
    'Token emergencia': 'Emergency token',
    'Token admin': 'Admin token',
    'Cancelar': 'Cancel',
    'Workspace': 'Workspace',
    'Seleccionar carpeta': 'Select folder',
    'Solo rutas dentro del workspace configurado.': 'Only paths inside the configured workspace.',
    'Cerrar selector': 'Close picker',
    'Resumen del entorno': 'Environment summary',
    'Controles del portal': 'Portal controls',
    'Vistas principales': 'Main views',
    'Filtros de proyectos': 'Project filters',
    'Auto-refresh activo': 'Auto-refresh on',
    'Auto-refresh pausado': 'Auto-refresh paused',
    'Auto-refresh bloqueado': 'Auto-refresh locked',
    'Acceso': 'Access',
    'Bloqueado': 'Locked',
    'Login local requerido': 'Local login required',
    'Ocultos hasta autenticar': 'Hidden until authenticated',
    'Oculto hasta autenticar': 'Hidden until authenticated',
    'Acceso requerido.': 'Access required.',
    'Sesion requerida': 'Session required',
    'Inventario protegido': 'Protected inventory',
    'Seguridad': 'Security',
    'Datos ocultos': 'Data hidden',
    'Los proyectos, servicios, URLs, puertos y avisos no se muestran sin una sesion local valida.': 'Projects, services, URLs, ports and notices are not shown without a valid local session.',
    'Entorno protegido': 'Protected environment',
    'Operacion bloqueada': 'Operation locked',
    'Inicia sesion o usa el token admin local para cargar el estado operativo.': 'Sign in or use the local admin token to load operational status.',
    'Bloqueado · inicia sesion': 'Locked · sign in',
    'Inicia sesion para ver el inventario local de StackDesk.': 'Sign in to view the local StackDesk inventory.',
    'Sesion requerida. No se muestran proyectos ni servicios hasta autenticar.': 'Session required. Projects and services are not shown until authentication.',
    'Sesion cerrada. No se muestran proyectos ni servicios hasta autenticar.': 'Session closed. Projects and services are not shown until authentication.',
    'Token local bloqueado. Inicia sesion para ver el inventario.': 'Local token locked. Sign in to view the inventory.',
    'Activo': 'Running',
    'Parado': 'Stopped',
    'Parcial': 'Partial',
    'Error': 'Error',
    'Sin proyectos': 'No projects',
    'Mixto': 'Mixed',
    'Revisar': 'Review',
    'Desconocido': 'Unknown',
    'No configurado': 'Not configured',
    'Ruta externa oculta': 'External path hidden',
    'Sin ejecutar': 'Not run',
    'Omitidos en portal': 'Skipped in portal',
    'CLI completo': 'Full CLI',
    'Arrancar': 'Start',
    'Parar': 'Stop',
    'Status': 'Status',
    'Infraestructura': 'Infrastructure',
    'Traefik Activo': 'Traefik running',
    'Traefik Parado': 'Traefik stopped',
    'Traefik Parcial': 'Traefik partial',
    'Traefik Error': 'Traefik error',
    'Portal': 'Portal',
    'Fallback': 'Fallback',
    'Entorno': 'Environment',
    'Portal activo': 'Portal running',
    'Docker sin lectura': 'Docker unreadable',
    'Puertos Docker externos': 'External Docker ports',
    'Sin lectura': 'Unreadable',
    'Docker no disponible': 'Docker unavailable',
    'No hay puertos publicados por contenedores fuera del registro de StackDesk.': 'No ports are published by containers outside the StackDesk registry.',
    'contenedor Docker': 'Docker container',
    'imagen n/a': 'image n/a',
    'Diagnostico': 'Diagnostics',
    'Comprobando': 'Checking',
    'Listo': 'Ready',
    'Checks': 'Checks',
    'Errores': 'Errors',
    'Warnings': 'Warnings',
    'Diagnostico del portal sin probes de puerto/DNS ni herramientas del host.': 'Portal diagnostics without host port/DNS probes or host tools.',
    'Diagnostico completo del host.': 'Full host diagnostics.',
    'Sin acciones pendientes en este diagnostico.': 'No pending actions in this diagnostic.',
    'Ejecuta una comprobacion operativa cuando algo no cuadre.': 'Run an operational check when something looks off.',
    'Comprobando...': 'Checking...',
    'Comprobar': 'Check',
    'Ver reporte': 'View report',
    'Setup incompleto': 'Incomplete setup',
    'Revisa manifest, compose o permisos antes de arrancar.': 'Review manifest, Compose or permissions before starting.',
    'Arranque parcial': 'Partial startup',
    'Hay servicios que no estan en estado esperado.': 'Some services are not in the expected state.',
    'Stack activo': 'Stack running',
    'Listo para abrir y verificar.': 'Ready to open and verify.',
    'Activo, pero sin URL principal.': 'Running, but without a primary URL.',
    'Listo para arrancar cuando lo necesites.': 'Ready to start when needed.',
    'Modo desalineado': 'Mode drift',
    'Puertos host activos': 'Host ports active',
    'Localhost ocupado': 'Localhost busy',
    'Servicios unhealthy': 'Unhealthy services',
    'Sin contenedores': 'No containers',
    'Compose no esta exponiendo servicios ahora mismo.': 'Compose is not exposing services right now.',
    'Sin URL principal': 'No primary URL',
    'No hay ruta Traefik o localhost lista para abrir.': 'No Traefik or localhost route is ready to open.',
    'HTTP con fallos': 'HTTP failures',
    'HTTP parcial': 'Partial HTTP',
    'HTTP verificado': 'HTTP verified',
    'Sin verificacion HTTP': 'No HTTP verification',
    'Pulsa Verificar para probar las URLs configuradas.': 'Click Verify to test configured URLs.',
    'Backups disponibles': 'Backups available',
    'Sin backups': 'No backups',
    'Crea un snapshot antes de tocar configuracion.': 'Create a snapshot before changing configuration.',
    'Atencion': 'Attention',
    'Todo tranquilo': 'All calm',
    'Puerto 80 y red web': 'Port 80 and web network',
    'Limpio': 'Clear',
    'Sin incidencias en el inventario actual.': 'No issues in the current inventory.',
    'Workspace limpio': 'Clean workspace',
    'Listo para conectar el primer stack local.': 'Ready to connect the first local stack.',
    'Recetas': 'Recipes',
    'Añadir proyecto': 'Add project',
    'Refrescar estado': 'Refresh status',
    'Servicios': 'Services',
    'sin contenedores': 'no containers',
    'Verificacion HTTP': 'HTTP verification',
    'Sin URLs verificables.': 'No verifiable URLs.',
    'Sin comprobacion reciente. Verificar prueba las URLs con curl y guarda evidencia en esta sesion.': 'No recent check. Verify tests URLs with curl and stores evidence in this session.',
    'Todo alcanzable': 'Everything reachable',
    'evidencia de sesion': 'session evidence',
    'Sin usuarios registrados': 'No registered users',
    'Solo son credenciales demo declaradas en StackDesk; no se escanea la base de datos ni se listan usuarios reales.': 'These are only demo credentials declared in StackDesk; the database is not scanned and real users are not listed.',
    'Passwords visibles solo en esta sesion del navegador.': 'Passwords are visible only in this browser session.',
    'Los passwords solo se revelan con rol admin o token local.': 'Passwords are revealed only with an admin role or local token.',
    'Ocultar passwords': 'Hide passwords',
    'Revelar passwords': 'Reveal passwords',
    'Password guardado - oculto': 'Password stored - hidden',
    'Sin password registrado': 'No password registered',
    'metadata local StackDesk': 'local StackDesk metadata',
    'Abrir': 'Open',
    'Reiniciar': 'Restart',
    'Verificar': 'Verify',
    'Backup': 'Backup',
    'Logs': 'Logs',
    'El proyecto ya esta activo.': 'The project is already running.',
    'El proyecto esta parado; usa Arrancar.': 'The project is stopped; use Start.',
    'No disponible con el estado actual.': 'Not available in the current state.',
    'El proyecto no esta arrancado.': 'The project is not running.',
    'Abre un preview para cambiar o reaplicar el modo.': 'Open a preview to change or reapply the mode.',
    'ahora': 'now',
    'Cargando proyectos...': 'Loading projects...',
    'No se pudo refrescar': 'Could not refresh',
    'No se pudo crear usuario': 'Could not create user',
    'Usuario creado': 'User created',
    'Passwords demo visibles': 'Demo passwords visible',
    'Passwords ocultos': 'Passwords hidden',
    'Sin logs.': 'No logs.',
    'Verificacion completada': 'Verification complete',
    'Etiqueta del backup': 'Backup label',
    'Backup creado': 'Backup created',
    'Backup no seleccionado.': 'No backup selected.',
    'Restauracion cancelada o confirmacion incorrecta.': 'Restore cancelled or confirmation did not match.',
    'Backup restaurado': 'Backup restored',
    'Preview desregistrar': 'Unregister preview',
    'Confirmacion cancelada o incorrecta.': 'Confirmation cancelled or incorrect.',
    'Proyecto desregistrado': 'Project unregistered',
    'Modo actualizado': 'Mode updated',
    'Accion completada': 'Action complete',
    'Resumen': 'Summary',
    'Estado': 'State',
    'Modo': 'Mode',
    'Traefik HTTPS': 'Traefik HTTPS',
    'Receta': 'Recipe',
    'Estrategia': 'Strategy',
    'Modo aplicado': 'Applied mode',
    'Sincronizado': 'Synced',
    'Sin comprobar': 'Unchecked',
    'Compose project': 'Compose project',
    'Compose file': 'Compose file',
    'Servicio app': 'App service',
    'Ruta': 'Path',
    'URL principal': 'Primary URL',
    'Evidencia': 'Evidence',
    'La verificacion HTTP ejecuta comprobaciones seguras contra las URLs configuradas del proyecto. No modifica contenedores ni archivos; solo guarda el resultado en esta sesion del portal.': 'HTTP verification runs safe checks against the project URLs. It does not change containers or files; it only stores the result in this portal session.',
    'Los backups son snapshots de archivos de configuracion que StackDesk puede tocar: .env, Compose, override, Vite config y dev.project.yaml. No incluyen bases de datos ni volumenes Docker.': 'Backups are snapshots of configuration files StackDesk may touch: .env, Compose, overrides, Vite config and dev.project.yaml. They do not include databases or Docker volumes.',
    'Crear backup ahora': 'Create backup now',
    'URLs': 'URLs',
    'Usuarios demo': 'Demo users',
    'Registro': 'Registry',
    'Desregistrar solo quita este proyecto del inventario de StackDesk. No para contenedores, no borra archivos y no elimina volumenes Docker.': 'Unregister only removes this project from StackDesk inventory. It does not stop containers, delete files or remove Docker volumes.',
    'Preview para desregistrar': 'Preview unregister',
    'Hay puertos publicados directamente en el host. Revísalo si esperabas que este stack solo entrara por Traefik.': 'Some ports are published directly on the host. Review this if you expected the stack to enter only through Traefik.',
    'Puede ser intencional en stacks legacy. Retíralo cuando ya no necesites el fallback localhost.': 'This may be intentional in legacy stacks. Remove it when you no longer need the localhost fallback.',
    'Este stack funciona por Traefik, pero un cambio a localhost chocaría con contenedores no registrados en StackDesk.': 'This stack works through Traefik, but switching to localhost would collide with containers not registered in StackDesk.',
    'Cargando historial de backups...': 'Loading backup history...',
    'Historial pendiente de cargar.': 'History pending load.',
    'Sin backups registrados.': 'No registered backups.',
    'ruta no mostrada': 'path hidden',
    'archivo no mostrado': 'file hidden',
    'Sistema': 'System',
    'Next actions': 'Next actions',
    'Entorno local': 'Local environment',
    'Versión': 'Version',
    'Proceso': 'Process',
    'Uptime': 'Uptime',
    'Red web': 'web network',
    'HTTPS local': 'Local HTTPS',
    'Puerto': 'Port',
    'Certificado': 'Certificate',
    'Generado': 'Generated',
    'Pendiente': 'Pending',
    'CA local': 'Local CA',
    'Disponible': 'Available',
    'Trust store': 'Trust store',
    'Scope': 'Scope',
    'Comando': 'Command',
    'Candado limpio': 'Clean padlock',
    'HTTPS funciona sin confianza local, pero el navegador avisara hasta ejecutar el comando de trust desde el host.': 'HTTPS works without local trust, but the browser will warn until the trust command is run from the host.',
    'Token escritura': 'Write token',
    'Requerido': 'Required',
    'No requerido': 'Not required',
    'Origen token': 'Token source',
    'Token file': 'Token file',
    'Usuarios locales': 'Local users',
    'Configurados': 'Configured',
    'Sin crear': 'Not created',
    'Sesion': 'Session',
    'Sin login': 'No login',
    'Host probes': 'Host probes',
    'Host tools': 'Host tools',
    'Token protegido': 'Protected token',
    'El valor del token no se muestra en la API ni en esta vista; las rutas externas se ocultan.': 'The token value is not shown in the API or this view; external paths are hidden.',
    'Entra como admin para ver y crear usuarios locales.': 'Sign in as admin to view and create local users.',
    'Pulsa Entrar para crear el primer admin local.': 'Click Sign in to create the first local admin.',
    'min. 8 caracteres': 'min. 8 characters',
    'Crear usuario': 'Create user',
    'Configura proyectos, gestiona usuarios y revela credenciales demo declaradas.': 'Configure projects, manage users and reveal declared demo credentials.',
    'Arranca, para, reinicia y opera infraestructura sin cambiar configuracion.': 'Start, stop, restart and operate infrastructure without changing configuration.',
    'Supervisa estado, URLs, logs y usuarios demo sin ejecutar acciones.': 'Monitor state, URLs, logs and demo users without running actions.',
    'Rol local': 'Local role',
    'Analizar con IA': 'Analyze with AI',
    'Ver JSON': 'View JSON',
    'Ocultar JSON': 'Hide JSON',
    'Registrar sin preparar': 'Register without preparing',
    'Preparar y arrancar en Traefik': 'Prepare and start in Traefik',
    'Preview de alta': 'Onboarding preview',
    'Registrado': 'Registered',
    'Requiere revision': 'Needs review',
    'Listo para preparar': 'Ready to prepare',
    'confianza': 'confidence',
    'Detectada automaticamente': 'Detected automatically',
    'Sin detectar': 'Not detected',
    'Sin servicios': 'No services',
    'Sin compose': 'No compose',
    'Traefik ya detectado': 'Traefik already detected',
    'StackDesk generara labels': 'StackDesk will generate labels',
    'Sin fallback local': 'No local fallback',
    'Analisis inteligente': 'Smart analysis',
    'Asistente local': 'Local assistant',
    'Fallback local': 'Local fallback',
    'Analisis de onboarding': 'Onboarding analysis',
    'Analisis generado localmente.': 'Analysis generated locally.',
    'Analisis local: no se envian archivos a proveedores externos.': 'Local analysis: files are not sent to external providers.',
    'Riesgos': 'Risks',
    'Recomendaciones': 'Recommendations',
    'Sin riesgos relevantes detectados.': 'No relevant risks detected.',
    'Scripts revisados': 'Reviewed scripts',
    'No se detectaron scripts de setup o arranque.': 'No setup or startup scripts were detected.',
    'Manifest sugerido': 'Suggested manifest',
    'Faltan senales para generar un manifest fiable.': 'More signals are needed to generate a reliable manifest.',
    'Puertos': 'Ports',
    'No se han detectado puertos explicitos; se usaran los defaults seguros de la receta.': 'No explicit ports were detected; safe recipe defaults will be used.',
    'Puertos detectados': 'Detected ports',
    'detectado': 'detected',
    'Conflictos localhost': 'Localhost conflicts',
    'proyecto': 'project',
    'compose externo': 'external compose',
    'servicio': 'service',
    'otro contenedor': 'another container',
    'registrado': 'registered',
    'Capacidades detectadas': 'Detected capabilities',
    'Preview no disponible': 'Preview unavailable',
    'Requiere revision.': 'Needs review.',
    'Plan de onboarding': 'Onboarding plan',
    'Escrituras': 'Writes',
    'archivos/registry': 'files/registry',
    'Comandos': 'Commands',
    'stop/up previstos': 'planned stop/up',
    'sin ejecucion': 'no execution',
    'Rollback': 'Rollback',
    'snapshots antes de escribir': 'snapshots before writing',
    'conflictos localhost': 'localhost conflicts',
    'cambios mas': 'more changes',
    'Los diffs de .env se muestran con secretos redacted.': '.env diffs are shown with secrets redacted.',
    'Modo seguro': 'Safe mode',
    'Preview CLI': 'CLI preview',
    'Aplicar CLI': 'Apply CLI',
    'Preview + arranque': 'Preview + start',
    'Aplicar + arranque': 'Apply + start',
    'Plan solo archivos': 'Files-only plan',
    'Plan con arranque/recreacion': 'Plan with start/recreate',
    'Reaplicar solo archivos': 'Reapply files only',
    'Aplicar solo archivos': 'Apply files only',
    'Reaplicar y arrancar': 'Reapply and start',
    'Aplicar y arrancar': 'Apply and start',
    'La configuracion cambiaria como funciona el proyecto. Revisa el motivo antes de aplicar.': 'The configuration would change how the project works. Check the reason before applying.',
    'Arranque bloqueado por conflictos localhost. Puedes aplicar solo archivos o ajustar puertos antes de arrancar.': 'Start is blocked by localhost conflicts. You can apply files only or adjust ports before starting.',
    'Accion reversible por YAML': 'YAML-reversible action',
    'Plan de desregistro': 'Unregister plan',
    'Desregistrar proyecto': 'Unregister project',
    'Leyendo carpetas...': 'Reading folders...',
    'Carpeta actual': 'Current folder',
    'Subir': 'Up',
    'Usar esta carpeta': 'Use this folder',
    'Sin subcarpetas.': 'No subfolders.',
    'Referencia': 'Reference',
    'Estados, avisos y etiquetas del portal.': 'States, warnings and portal tags.',
    'Estados': 'States',
    'Todos los servicios esperados estan running.': 'All expected services are running.',
    'Todos los servicios esperados estan activos.': 'All expected services are running.',
    'No hay contenedores activos para ese proyecto.': 'There are no active containers for that project.',
    'Hay servicios levantados, pero no todos o con warnings.': 'Some services are up, but not all or with warnings.',
    'Hay servicios levantados, pero no todos o con avisos.': 'Some services are up, but not all or with warnings.',
    'StackDesk no puede leer o validar correctamente el proyecto.': 'StackDesk cannot read or validate the project correctly.',
    'Modos': 'Modes',
    'El proyecto se abre con dominio .test y no deberia publicar app ports directos.': 'The project opens with a .test domain and should not publish app ports directly.',
    'El proyecto publica puertos directos en tu maquina. Util como fallback.': 'The project publishes direct ports on your machine. Useful as a fallback.',
    'StackDesk arranca Compose usando el archivo base y el modo elegido.': 'StackDesk starts Compose using the base file and selected mode.',
    'StackDesk mantiene docker-compose.override.yml para respetar proyectos existentes.': 'StackDesk keeps docker-compose.override.yml to respect existing projects.',
    'Avisos': 'Warnings',
    'Puertos publicados por contenedores que no estan registrados como proyectos StackDesk.': 'Ports published by containers that are not registered as StackDesk projects.',
    'Cambiar ese proyecto a localhost chocaria con puertos ya publicados.': 'Switching that project to localhost would collide with already published ports.',
    'Un proyecto en modo Traefik sigue publicando puertos directos. Puede ser intencional o legacy.': 'A project in Traefik mode is still publishing direct ports. It may be intentional or legacy.',
    'El proyecto esta arriba, pero aun no has pulsado Verificar para guardar evidencia.': 'The project is up, but you have not clicked Verify yet to save evidence.',
    'Accion fallida': 'Action failed',
    'Accion no disponible': 'Action unavailable',
    'El portal esta en modo solo lectura.': 'The portal is running in read-only mode.',
    'Tu rol no tiene permiso para esta accion.': 'Your role cannot perform this action.',
    'Scan fallido': 'Scan failed',
    'Analizando...': 'Analyzing...',
    'Analisis fallido': 'Analysis failed',
    'Proyecto registrado': 'Project registered',
    'Registro fallido': 'Registration failed',
    'Preview limpiado': 'Preview cleared',
    'El analisis de carpeta se ha retirado.': 'The folder analysis has been cleared.',
    'Diagnostico completado': 'Diagnostics complete',
    'Hay acciones pendientes': 'There are pending actions',
    'Workspace listo': 'Workspace ready',
    'Diagnostico fallido': 'Diagnostics failed',
    'Acceso fallido': 'Access failed',
    'Token admin local': 'Local admin token',
    'Acciones de escritura desbloqueadas en esta pestana.': 'Write actions unlocked in this tab.',
    'Token cancelado': 'Token cancelled',
    'Acceso cancelado.': 'Access cancelled.',
    'No se pudo cerrar sesion': 'Could not sign out',
    'Sesion cerrada': 'Session closed',
    'Las acciones de escritura volveran a pedir acceso.': 'Write actions will ask for access again.',
    'Sesion bloqueada': 'Session locked',
    'Las acciones de escritura volveran a pedir el token.': 'Write actions will ask for the token again.',
    'Sesion local': 'Local session',
    'Acciones desbloqueadas para tu rol.': 'Actions unlocked for your role.',
    'Sesion activa. Pulsa para cerrar o bloquear el acceso local.': 'Active session. Click to sign out or lock local access.',
    'Entra con usuario local para arrancar, parar, crear backups o aplicar cambios.': 'Sign in with a local user to start, stop, create backups or apply changes.',
    'Pega el token admin local de StackDesk. Ruta por defecto: .dev-workspace/portal-write-token. Se guarda solo en esta pestana.': 'Paste the local StackDesk admin token. Default path: .dev-workspace/portal-write-token. It is stored only in this tab.',
    'Token de escritura requerido para esta accion.': 'Write token required for this action.',
    'Traefik listo': 'Traefik ready',
    'Infraestructura arrancada': 'Infrastructure started',
    'No se pudo arrancar Traefik': 'Could not start Traefik',
    'Atención': 'Attention',
    'Añadir': 'Add',
    'Lista': 'List',
    'Tarjetas': 'Cards',
    'Filtros': 'Filters',
    'Sin filtros': 'No filters',
    'Buscar proyecto': 'Search project',
    'Filtrar por estado': 'Filter by state',
    'Filtrar por receta': 'Filter by recipe',
    'Todos': 'All',
    'Todas las recetas': 'All recipes',
    'Activos': 'Running',
    'Parciales': 'Partial',
    'Parados': 'Stopped',
    'Atención ahora': 'Attention now',
    'Atención e infraestructura': 'Attention and infrastructure',
    'Operación': 'Operations',
    'Revisa recovery, diagnóstico, puertos externos y estado del workspace.': 'Review recovery, diagnostics, external ports and workspace state.',
    'Entorno y administración': 'Environment and administration',
    'Ajustes y administración': 'Settings and administration',
    'Administración': 'Administration',
    'Entorno y seguridad': 'Environment and security',
    'Acceso rápido a configuración local, seguridad, automatización y referencias.': 'Quick access to local configuration, security, automation and references.',
    'Abrir entorno': 'Open environment',
    'Autorecuperación': 'Auto-recovery',
    'Configura recovery manual o automático sin exponer endpoints públicos.': 'Configure manual or automatic recovery without exposing public endpoints.',
    'Arranca Traefik y la red web compartida cuando Docker esté listo.': 'Start Traefik and the shared web network when Docker is ready.',
    'Glosario operativo para entender estados, modos y acciones.': 'Operational glossary for states, modes and actions.',
    'Aviso': 'Notice',
    'Sin incidencias': 'No issues',
    'Ver todo': 'View all',
    'Recuperar': 'Recover',
    'Recuperar workspace': 'Recover workspace',
    'Recuperar proyecto': 'Recover project',
    'Recovery proyecto': 'Project recovery',
    'Recovery workspace': 'Workspace recovery',
    'Recovery ejecutado': 'Recovery executed',
    'Preview recovery workspace': 'Workspace recovery preview',
    'Preview sin cambios': 'No-change preview',
    'Ejecutar recovery': 'Run recovery',
    'No hay acciones recuperables para este alcance.': 'No recoverable actions for this scope.',
    'Recovery ejecutado sin resultados detallados.': 'Recovery ran without detailed results.',
    'Completado con avisos': 'Completed with warnings',
    'Workspace recuperado': 'Workspace recovered',
    'Acciones': 'Actions',
    'del proyecto': 'from the project',
    'del workspace': 'from the workspace',
    'Riesgo': 'Risk',
    'bajo': 'low',
    'sin borrar datos': 'without deleting data',
    'Ejecucion': 'Execution',
    'Manual': 'Manual',
    'requiere confirmar': 'requires confirmation',
    'Sin plan': 'No plan',
    'Analiza el workspace para detectar stacks parados o parciales.': 'Analyze the workspace to detect stopped or partial stacks.',
    'Configurar': 'Configure',
    'Configurar auto': 'Configure auto',
    'Reanalizar': 'Reanalyze',
    'No hay acciones de recuperacion pendientes.': 'No pending recovery actions.',
    'Auto bloqueado': 'Auto blocked',
    'Auto activo': 'Auto enabled',
    'Auto manual': 'Manual auto',
    'Manual por defecto': 'Manual by default',
    'El portal esta en modo solo lectura; la autorecuperacion configurada no ejecutara acciones.': 'The portal is in read-only mode; configured auto-recovery will not run actions.',
    'Autorecuperacion desactivada; Recovery solo ejecuta acciones manuales.': 'Auto-recovery is disabled; Recovery only runs manual actions.',
    'Autorecuperacion': 'Auto-recovery',
    'Configuracion': 'Configuration',
    'Activar autorecuperacion': 'Enable auto-recovery',
    'Intervalo (segundos)': 'Interval (seconds)',
    'Primer chequeo (segundos)': 'First check (seconds)',
    'Guardar': 'Save',
    'Origen': 'Source',
    'Guardada desde UI': 'Saved from UI',
    'Inicializada desde variables de entorno': 'Initialized from environment variables',
    'Valores por defecto': 'Default values',
    'Archivo': 'File',
    'Siguiente ciclo': 'Next run',
    'No programado': 'Not scheduled',
    'Ultimo resultado': 'Last result',
    'Sin borrados': 'No deletion',
    'La autorecuperacion usa el mismo plan seguro de Recovery Center: propone y ejecuta arranques con docker compose up -d, sin eliminar volumenes.': 'Auto-recovery uses the same safe Recovery Center plan: it proposes and runs starts with docker compose up -d, without deleting volumes.',
    'Solo lectura': 'Read-only',
    'El portal esta en modo read-only, asi que esta configuracion no se puede modificar desde la UI.': 'The portal is in read-only mode, so this setting cannot be changed from the UI.',
    'Operaciones': 'Operations',
    'Activa': 'Enabled',
    'Intervalo': 'Interval',
    'UI persistida': 'Persisted UI',
    'Variables de entorno': 'Environment variables',
    'Por defecto': 'Default',
    'Bloqueada': 'Blocked',
    'No bloqueada': 'Not blocked',
    'Ultimo ciclo': 'Last run',
    'Recovery controlado': 'Controlled recovery',
    'Por defecto StackDesk recomienda y espera accion manual. Puedes activar la autorecuperacion desde Recovery Center; las variables de entorno quedan como configuracion inicial para despliegues privados.': 'By default StackDesk recommends and waits for manual action. You can enable auto-recovery from Recovery Center; environment variables remain initial configuration for private deployments.',
    'Recetas activas': 'Active recipes',
    'Sin recetas cargadas': 'No recipes loaded',
    'No hay puertos externos publicados.': 'No external ports are published.',
    'puertos truncados': 'ports truncated',
    'Salud': 'Health',
    'Actividad': 'Activity',
    'Config': 'Config',
    'Salud y modo': 'Health and mode',
    'La verificacion HTTP ejecuta comprobaciones seguras contra las URLs configuradas del proyecto. No modifica contenedores ni archivos; guarda evidencia persistente sanitizada en el workspace.': 'HTTP verification runs safe checks against the project URLs. It does not change containers or files; it stores sanitized persistent evidence in the workspace.',
    'Editar metadata': 'Edit metadata',
    'Linea de tiempo de acciones registradas por StackDesk para este proyecto, con actor, resultado y duracion cuando esta disponible.': 'Timeline of actions recorded by StackDesk for this project, with actor, result and duration when available.',
    'No activo': 'Inactive',
    'Tarea': 'Task',
    'Flujo enfocado': 'Focused flow',
    'Contexto del proyecto': 'Project context',
    'Detalle completo': 'Full detail',
    'Salud reciente': 'Recent health',
    'Nombre': 'Name',
    'URL Traefik': 'Traefik URL',
    'URL localhost': 'Localhost URL',
    'URL Mailpit': 'Mailpit URL',
    'Puerto app': 'App port',
    'Puerto Vite': 'Vite port',
    'Puerto Mailpit': 'Mailpit port',
    'Formato usuarios: email | rol | referencia. No se aceptan passwords crudos desde este editor.': 'User format: email | role | reference. Raw passwords are not accepted from this editor.',
    'Previsualizar y guardar': 'Preview and save',
    'Editor de metadata no encontrado.': 'Metadata editor not found.',
    'Escanea un proyecto Compose, revisa el plan y prepara su modo Traefik o localhost.': 'Scan a Compose project, review the plan and prepare Traefik or localhost mode.',
    'Ya registrado como': 'Already registered as',
    'Ver detalle': 'View detail',
    'Preview pendiente': 'Preview pending',
    'El plan se calculara antes de aplicar cambios.': 'The plan will be calculated before changes are applied.',
    'Alta guiada de proyecto': 'Guided project onboarding',
    'Progreso de alta': 'Onboarding progress',
    'Carpeta': 'Folder',
    'Scan': 'Scan',
    'Preview': 'Preview',
    'Aplicar': 'Apply',
    'Recomendado': 'Recommended',
    'Traefik HTTP': 'Traefik HTTP',
    'Registra, prepara labels y arranca el stack con URL .test local.': 'Register, prepare labels and start the stack with a local .test URL.',
    'TLS local': 'Local TLS',
    'Usa HTTPS cuando el proxy local y certificados ya estan listos.': 'Use HTTPS when the local proxy and certificates are ready.',
    'Inventario': 'Inventory',
    'Solo registrar': 'Register only',
    'Anade el proyecto al registro sin tocar archivos ni arrancar contenedores.': 'Add the project to the registry without touching files or starting containers.',
    'Host tool probes': 'Host tool probes',
    'Omitidos': 'Skipped',
    'Sin acciones pendientes': 'No pending actions',
    'Root': 'Root',
    'Registry': 'Registry',
    'Proyecto Compose': 'Compose project',
    'Dashboard': 'Dashboard',
    'Header': 'Header',
  },
};

const COPY_PATTERNS = {
  en: [
    [/^(\d+) proyectos registrados\.$/u, '$1 registered projects.'],
    [/^(\d+) activos$/u, '$1 running'],
    [/^(\d+) items$/u, '$1 items'],
    [/^(\d+) avisos$/u, '$1 notices'],
    [/^(\d+) acciones$/u, '$1 actions'],
    [/^(\d+) filtros activos$/u, '$1 active filters'],
    [/^1 filtro activo$/u, '1 active filter'],
    [/^(\d+) recuperables$/u, '$1 recoverable'],
    [/^(\d+) puertos externos$/u, '$1 external ports'],
    [/^(\d+) puertos truncados$/u, '$1 ports truncated'],
    [/^\+(\d+) mas$/u, '+$1 more'],
    [/^\+(\d+) mas\.$/u, '+$1 more.'],
    [/^\+(\d+) senales mas$/u, '+$1 more signals'],
    [/^\+(\d+) cambios mas$/u, '+$1 more changes'],
    [/^(\d+) usuarios demo$/u, '$1 demo users'],
    [/^(\d+) backups$/u, '$1 backups'],
    [/^(\d+) copias$/u, '$1 backups'],
    [/^(\d+)\/(\d+) servicios$/u, '$1/$2 services'],
    [/^(\d+)\/(\d+) activos$/u, '$1/$2 running'],
    [/^(\d+) unhealthy$/u, '$1 unhealthy'],
    [/^(\d+) no saludables$/u, '$1 unhealthy'],
    [/^(\d+)\/(\d+) activos · (\d+) no saludables$/u, '$1/$2 running · $3 unhealthy'],
    [/^(\d+) archivos$/u, '$1 files'],
    [/^(\d+) archivos · (.+)$/u, '$1 files · $2'],
    [/^(\d+) fallos$/u, '$1 failures'],
    [/^(.+) · evidencia de sesion$/u, '$1 · session evidence'],
    [/^Principal: (.+)$/u, 'Primary: $1'],
    [/^Activo · actualizado ahora$/u, 'Running · updated now'],
    [/^Parado · actualizado ahora$/u, 'Stopped · updated now'],
    [/^Parcial · actualizado ahora$/u, 'Partial · updated now'],
    [/^Error · actualizado ahora$/u, 'Error · updated now'],
    [/^Traefik Activo · portal Activo · (.+) puertos externos · (.+) avisos$/u, 'Traefik running · portal running · $1 external ports · $2 notices'],
    [/^Traefik Activo · portal Parado · (.+) puertos externos · (.+) avisos$/u, 'Traefik running · portal stopped · $1 external ports · $2 notices'],
    [/^Traefik Parado · portal Activo · (.+) puertos externos · (.+) avisos$/u, 'Traefik stopped · portal running · $1 external ports · $2 notices'],
    [/^Traefik (.+) · portal (.+) · (.+) puertos externos · (.+) avisos$/u, 'Traefik $1 · portal $2 · $3 external ports · $4 notices'],
    [/^(.+) · actualizado (.+)$/u, '$1 · updated $2'],
    [/^Auto cada (.+)$/u, 'Auto every $1'],
    [/^Autorecuperacion configurada cada (.+)\.$/u, 'Auto-recovery configured every $1.'],
    [/^Ultimo ciclo: (\d+) acciones, (\d+) fallos\.$/u, 'Last run: $1 actions, $2 failures.'],
    [/^Proximo ciclo: (.+)\.$/u, 'Next run: $1.'],
    [/^Activa cada (.+)$/u, 'Enabled every $1'],
    [/^(\d+) acciones, (\d+) fallos$/u, '$1 actions, $2 failures'],
    [/^(\d+) acciones · (\d+) comandos · ejecucion manual$/u, '$1 actions · $2 commands · manual execution'],
    [/^StackDesk recuperara (.+) con las acciones pendientes del plan actual\. Usa docker compose up -d para servicios faltantes y no borra volumenes ni ejecuta down -v\.$/u, 'StackDesk will recover $1 with the pending actions from the current plan. It uses docker compose up -d for missing services and does not delete volumes or run down -v.'],
    [/^Preview recovery: (.+)$/u, 'Recovery preview: $1'],
    [/^Recovery ejecutado: (.+)$/u, 'Recovery executed: $1'],
    [/^Ya registrado como (.+)\.$/u, 'Already registered as $1.'],
    [/^(.+) carpetas$/u, '$1 folders'],
    [/^Restaurar backup (.+) de (.+)$/u, 'Restore backup $1 for $2'],
    [/^Verificar URLs de (.+)$/u, 'Verify URLs for $1'],
    [/^Crear backup de (.+)$/u, 'Create backup for $1'],
    [/^Logs de (.+)$/u, 'Logs for $1'],
    [/^Detalle de (.+)$/u, 'Details for $1'],
    [/^Abrir (.+)$/u, 'Open $1'],
    [/^Arrancar (.+)$/u, 'Start $1'],
    [/^Parar (.+)$/u, 'Stop $1'],
    [/^Reiniciar (.+)$/u, 'Restart $1'],
    [/^Preview para desregistrar (.+)$/u, 'Preview unregister for $1'],
    [/^Password: (.+)$/u, 'Password: $1'],
    [/^Referencia: (.+)$/u, 'Reference: $1'],
    [/^Ref: (.+)$/u, 'Ref: $1'],
    [/^Detectado (.+) frente a (.+)\.$/u, 'Detected $1 instead of $2.'],
    [/^(.+) servicios reportan health negativo\.$/u, '$1 services report negative health.'],
    [/^(.+) URLs no respondieron en la ultima verificacion\.$/u, '$1 URLs did not respond in the last verification.'],
    [/^(.+) checks omitidos en la ultima verificacion\.$/u, '$1 checks were skipped in the last verification.'],
    [/^(.+)\/(.+) URLs alcanzables\.$/u, '$1/$2 URLs reachable.'],
    [/^(.+) snapshots registrados\.$/u, '$1 snapshots registered.'],
    [/^(.+): (\d+) credenciales declaradas$/u, '$1: $2 declared credentials'],
    [/^(.+): credenciales demo ocultas$/u, '$1: demo credentials hidden'],
    [/^(.+): (\d+) archivos guardados$/u, '$1: $2 files saved'],
    [/^(.+): (\d+) archivos restaurados$/u, '$1: $2 files restored'],
    [/^(.+): ya no aparece en el inventario de StackDesk$/u, '$1: removed from StackDesk inventory'],
    [/^(.+) ahora usa (.+) y se arrancara$/u, '$1 now uses $2 and will start'],
    [/^(.+) ahora usa (.+)$/u, '$1 now uses $2'],
    [/^(.+) tiene rol (.+)\.$/u, '$1 has role $2.'],
    [/^Cambiar a localhost chocaría con (.+)\.$/u, 'Switching to localhost would collide with $1.'],
    [/^Traefik sigue como principal; también queda publicado directamente (.+)\.$/u, 'Traefik remains primary; $1 is also directly published.'],
    [/^Traefik sigue como principal; también queda directo (.+) como fallback localhost\.$/u, 'Traefik remains primary; $1 also remains as localhost fallback.'],
  ],
};

const UI_STORAGE_VERSION = '2026-05-operations-ui';
const uiPreferences = initializeUiPreferences();

let currentLanguage = detectLanguage();

const state = {
  projects: [],
  allProjects: [],
  summary: null,
  system: null,
  events: [],
  recovery: null,
  projectFilters: {
    q: '',
    state: '',
    recipe: '',
    attention: false,
    view: uiPreferences.projectView,
  },
  projectFilterPanelTouched: false,
  paused: false,
  loading: false,
  lastScan: null,
  lastPreview: null,
  lastAiAnalysis: null,
  verificationEvidence: new Map(),
  backupHistory: new Map(),
  projectActivity: new Map(),
  projectLogs: new Map(),
  demoCredentials: new Map(),
  doctor: null,
  doctorLoading: false,
  doctorError: null,
  auth: null,
  locked: false,
  lockMessage: '',
  folderBrowser: null,
  currentView: uiPreferences.currentView,
};

let refreshTimer = null;
let pendingAuth = null;

function detectLanguage() {
  const requested = new URLSearchParams(window.location.search ?? '').get('lang');
  if (SUPPORTED_LANGUAGES.has(requested)) {
    safeStorageSet(LANGUAGE_STORAGE_KEY, requested);
    return requested;
  }

  const stored = safeStorageGet(LANGUAGE_STORAGE_KEY);
  if (SUPPORTED_LANGUAGES.has(stored)) {
    return stored;
  }

  const browserLanguage = String(globalThis.navigator?.languages?.[0] ?? globalThis.navigator?.language ?? '').toLowerCase();
  if (browserLanguage.startsWith('en')) {
    return 'en';
  }
  if (browserLanguage.startsWith('es')) {
    return 'es';
  }
  return 'es';
}

function safeStorageGet(key) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // Local storage may be disabled; language still works for the current page.
  }
}

function initializeUiPreferences() {
  const storedVersion = safeStorageGet('stackdesk.uiVersion');
  if (storedVersion !== UI_STORAGE_VERSION) {
    safeStorageSet('stackdesk.projectView', 'list');
    safeStorageSet('stackdesk.currentView', 'projects');
    safeStorageSet('stackdesk.uiVersion', UI_STORAGE_VERSION);
    return { projectView: 'list', currentView: 'projects' };
  }

  return {
    projectView: safeStorageGet('stackdesk.projectView') || 'list',
    currentView: safeStorageGet('stackdesk.currentView') || 'projects',
  };
}

function setLanguage(language, options = {}) {
  if (!SUPPORTED_LANGUAGES.has(language)) {
    return;
  }
  currentLanguage = language;
  if (options.persist !== false) {
    safeStorageSet(LANGUAGE_STORAGE_KEY, language);
  }
  applyLanguage();
}

function applyLanguage(root = null) {
  document.documentElement?.setAttribute?.('lang', currentLanguage);
  updateLanguageControls();
  localizeDom(root ?? document.body);
}

function updateLanguageControls() {
  if (!languageSwitch?.querySelectorAll) {
    return;
  }
  for (const button of languageSwitch.querySelectorAll('button[data-language]')) {
    button.setAttribute('aria-pressed', String(button.dataset.language === currentLanguage));
  }
  languageSwitch.setAttribute('aria-label', translateCopy('Idioma'));
}

function translateCopy(value) {
  const source = String(value ?? '');
  if (currentLanguage === 'es') {
    return source;
  }

  const direct = COPY[currentLanguage]?.[source];
  if (direct) {
    return direct;
  }

  for (const [pattern, replacement] of COPY_PATTERNS[currentLanguage] ?? []) {
    if (pattern.test(source)) {
      return source.replace(pattern, replacement);
    }
  }

  return source;
}

function translatedNodeText(value) {
  const source = String(value ?? '');
  const trimmed = source.trim();
  if (!trimmed) {
    return source;
  }
  return source.replace(trimmed, translateCopy(trimmed));
}

function shouldSkipLocalization(node) {
  const parent = node?.parentElement;
  return Boolean(parent?.closest?.('code, pre, script, style, [data-i18n-skip]'));
}

function localizeDom(root = null) {
  if (!root || !document.createTreeWalker) {
    return;
  }

  const walker = document.createTreeWalker(root, 4);
  const textNodes = [];
  while (walker.nextNode()) {
    textNodes.push(walker.currentNode);
  }

  for (const node of textNodes) {
    if (shouldSkipLocalization(node)) {
      continue;
    }
    if (!originalTextNodes.has(node)) {
      originalTextNodes.set(node, node.nodeValue);
    }
    node.nodeValue = translatedNodeText(originalTextNodes.get(node));
  }

  const elements = root.querySelectorAll ? [root, ...root.querySelectorAll('*')] : [root];
  for (const element of elements) {
    localizeAttributes(element);
  }
}

function localizeAttributes(element) {
  if (!element?.getAttribute || element.closest?.('code, pre, script, style, [data-i18n-skip]')) {
    return;
  }

  const attrs = ['aria-label', 'title', 'placeholder'];
  let originals = originalAttributes.get(element);
  if (!originals) {
    originals = {};
    originalAttributes.set(element, originals);
  }

  for (const attr of attrs) {
    if (!element.hasAttribute?.(attr)) {
      continue;
    }
    if (!(attr in originals)) {
      originals[attr] = element.getAttribute(attr);
    }
    element.setAttribute(attr, translateCopy(originals[attr]));
  }
}

function requiresReadAuth() {
  return state.auth?.readAuthRequired !== false;
}

function hasReadAccess() {
  return !requiresReadAuth() || Boolean(state.auth?.session) || hasWriteToken();
}

function clearSensitiveState() {
  state.projects = [];
  state.allProjects = [];
  state.summary = null;
  state.system = null;
  state.events = [];
  state.recovery = null;
  state.lastScan = null;
  state.lastPreview = null;
  state.lastAiAnalysis = null;
  state.verificationEvidence.clear();
  state.backupHistory.clear();
  state.projectActivity.clear();
  state.projectLogs.clear();
  state.demoCredentials.clear();
  state.doctor = null;
  state.doctorLoading = false;
  state.doctorError = null;
  state.folderBrowser = null;
}

function renderLockedState(message = 'Inicia sesion para ver el inventario local de StackDesk.') {
  state.locked = true;
  state.lockMessage = message;
  clearSensitiveState();
  if (detailDialog.open) {
    detailDialog.close();
  }
  if (folderDialog.open) {
    folderDialog.close();
  }
  summaryEl.innerHTML = [
    metricCard('Acceso', 'Bloqueado', 'Login local requerido', 'partial'),
    metricCard('Proyectos', '-', 'Ocultos hasta autenticar', 'stopped'),
    metricCard('Servicios', '-', 'Ocultos hasta autenticar', 'stopped'),
    metricCard('Traefik', '-', 'Oculto hasta autenticar', 'stopped'),
  ].join('');
  projectCountEl.textContent = 'Acceso requerido.';
  projectsEl.innerHTML = `
    <div class="locked-state" role="status">
      <span class="eyebrow">Sesion requerida</span>
      <h3>Inventario protegido</h3>
      <p>${escapeHtml(message)}</p>
    </div>
  `;
  attentionRail.innerHTML = `
    <section class="attention-panel">
      <span class="eyebrow">Seguridad</span>
      <h3>Datos ocultos</h3>
      <p>Los proyectos, servicios, URLs, puertos y avisos no se muestran sin una sesion local valida.</p>
    </section>
  `;
  systemPanel.innerHTML = `
    <div class="locked-state" role="status">
      <span class="eyebrow">Entorno protegido</span>
      <h3>Operacion bloqueada</h3>
      <p>Inicia sesion o usa el token admin local para cargar el estado operativo.</p>
    </div>
  `;
  statusLineEl.textContent = 'Bloqueado · inicia sesion';
  refreshMeter.textContent = 'Auto-refresh bloqueado';
  refreshMeter.classList.add('is-paused');
  setView('projects', { silent: true });
  applyLanguage();
}

function unlockSensitiveState() {
  state.locked = false;
  state.lockMessage = '';
}

function requestAuthAndRefresh() {
  return requestAuth()
    .then(() => refresh({ silent: true }))
    .catch(() => {});
}

async function api(path, options = {}, retryAuth = true) {
  const method = String(options.method ?? 'GET').toUpperCase();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers ?? {}),
  };
  let token = storedWriteToken();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    if (!token && !state.auth?.session) {
      await requestAuth();
    }
    token = storedWriteToken();
  }
  if (token) {
    headers['X-StackDesk-Write-Token'] = token;
  }

  const response = await fetch(path, {
    ...options,
    method,
    headers,
    credentials: 'same-origin',
  });
  const body = await response.json();
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      sessionStorage.removeItem(WRITE_TOKEN_STORAGE_KEY);
      await refreshAuth().catch(() => {
        state.auth = { ...(state.auth ?? {}), session: null };
      });
      updateWriteSessionState();
      if (retryAuth && method === 'GET' && !hasReadAccess()) {
        clearSensitiveState();
        renderLockedState('Sesion requerida. No se muestran proyectos ni servicios hasta autenticar.');
        await requestAuth();
        return api(path, options, false);
      }
      if (!hasReadAccess()) {
        renderLockedState('Sesion requerida. No se muestran proyectos ni servicios hasta autenticar.');
      }
    }
    const error = new Error(body.error ?? 'Request failed');
    error.status = response.status;
    throw error;
  }
  return body;
}

async function authApi(path, options = {}) {
  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
    credentials: 'same-origin',
    body: options.body,
  });
  const body = await response.json();
  if (!response.ok) {
    const error = new Error(body.error ?? 'Auth request failed');
    error.status = response.status;
    throw error;
  }
  return body;
}

function storedWriteToken() {
  return sessionStorage.getItem(WRITE_TOKEN_STORAGE_KEY);
}

function getWriteToken() {
  const token = window.prompt(translateCopy('Pega el token admin local de StackDesk. Ruta por defecto: .dev-workspace/portal-write-token. Se guarda solo en esta pestana.'));
  if (!token) {
    throw new Error(translateCopy('Token de escritura requerido para esta accion.'));
  }
  sessionStorage.setItem(WRITE_TOKEN_STORAGE_KEY, token.trim());
  updateWriteSessionState();
  return token.trim();
}

function hasWriteToken() {
  return Boolean(storedWriteToken());
}

function updateWriteSessionState() {
  const session = state.auth?.session;
  const unlocked = Boolean(session) || hasWriteToken();
  sessionButton.textContent = session ? sessionButtonLabel(session) : (unlocked ? 'Token admin' : 'Entrar');
  sessionButton.classList.toggle('is-unlocked', unlocked);
  sessionButton.setAttribute('aria-pressed', String(unlocked));
  sessionButton.title = session
    ? sessionButtonTitle(session)
    : (unlocked
      ? 'Token admin activo. Pulsa para ver opciones.'
      : 'Entra con usuario local para arrancar, parar, crear backups o aplicar cambios.');
  sessionButton.setAttribute('aria-expanded', String(sessionDialog.open));
  localizeDom(sessionButton);
}

function sessionButtonLabel(session) {
  const username = String(session?.username ?? 'usuario');
  const role = String(session?.role ?? '').trim();
  const roleLabel = currentLanguage === 'en' ? 'role' : 'rol';
  return role ? `${username} · ${roleLabel} ${role}` : username;
}

function sessionButtonTitle(session) {
  const username = String(session?.username ?? 'usuario');
  const role = String(session?.role ?? '').trim();
  const roleLabel = currentLanguage === 'en' ? 'role' : 'rol';
  return `Sesion activa: ${username}${role ? `, ${roleLabel} ${role}` : ''}. Pulsa para ver opciones.`;
}

function updateAuthCancelVisibility() {
  authCancel.hidden = !hasReadAccess();
  authCancel.setAttribute('aria-hidden', String(authCancel.hidden));
}

function openLoginAfterLock() {
  updateAuthCancelVisibility();
  requestAuthAndRefresh();
}

function renderSessionMeta(rows) {
  sessionMeta.innerHTML = rows
    .map(([label, value]) => `<span><strong>${escapeHtml(label)}</strong>${escapeHtml(value)}</span>`)
    .join('');
}

function showSessionDialog() {
  const session = state.auth?.session;
  if (session) {
    sessionTitle.textContent = 'Cuenta local';
    sessionCopy.textContent = 'Usuario local activo.';
    sessionLogoutButton.textContent = 'Cerrar sesión';
    sessionLogoutButton.dataset.sessionAction = 'logout';
    renderSessionMeta([
      ['Usuario', session.username],
      ['Rol', session.role],
    ]);
  } else if (hasWriteToken()) {
    sessionTitle.textContent = 'Token local';
    sessionCopy.textContent = 'Token activo en esta pestaña.';
    sessionLogoutButton.textContent = 'Bloquear token';
    sessionLogoutButton.dataset.sessionAction = 'lock-token';
    renderSessionMeta([
      ['Tipo', 'Token admin'],
    ]);
  } else {
    requestAuthAndRefresh();
    return;
  }

  if (!sessionDialog.open) {
    sessionDialog.showModal();
  }
  sessionButton.setAttribute('aria-expanded', 'true');
  applyLanguage(sessionDialog);
}

function closeSessionDialog() {
  if (sessionDialog.open) {
    sessionDialog.close();
  }
  sessionButton.setAttribute('aria-expanded', 'false');
}

async function endCurrentAccess() {
  if (state.auth?.session) {
    try {
      await authApi('/api/auth/logout', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      closeSessionDialog();
      await refreshAuth();
      renderLockedState('Sesion cerrada. No se muestran proyectos ni servicios hasta autenticar.');
      openLoginAfterLock();
      showToast('Sesion cerrada', 'Las acciones de escritura volveran a pedir acceso.', 'warning');
    } catch (error) {
      await refreshAuth();
      if (!hasReadAccess()) {
        closeSessionDialog();
        renderLockedState('Sesion requerida. No se muestran proyectos ni servicios hasta autenticar.');
        openLoginAfterLock();
        return;
      }
      showToast('No se pudo cerrar sesion', error.message, 'error');
    }
    return;
  }

  if (hasWriteToken()) {
    sessionStorage.removeItem(WRITE_TOKEN_STORAGE_KEY);
    closeSessionDialog();
    await refreshAuth();
    updateWriteSessionState();
    if (!hasReadAccess()) {
      renderLockedState('Token local bloqueado. Inicia sesion para ver el inventario.');
      openLoginAfterLock();
    }
    showToast('Sesion bloqueada', 'Las acciones de escritura volveran a pedir el token.', 'warning');
  }
}

function requestAuth() {
  if (pendingAuth) {
    return pendingAuth.promise;
  }

  const hasUsers = state.auth?.hasUsers ?? true;
  const needsBootstrapToken = !hasUsers && Boolean(state.auth?.bootstrapTokenRequired);
  authTitle.textContent = hasUsers ? 'Entrar en StackDesk' : 'Crear admin local';
  authCopy.textContent = hasUsers
    ? 'Usa un usuario local. El token de emergencia sigue disponible para recuperacion o automatizaciones.'
    : (needsBootstrapToken
      ? 'No hay usuarios locales. Por seguridad, StackDesk pedira el token admin local antes de crear el primer admin.'
      : 'No hay usuarios locales. Crea el primer admin para operar StackDesk con login normal.');
  authSubmit.textContent = hasUsers ? 'Entrar' : 'Crear admin';
  authPassword.value = '';
  authUsername.value = hasUsers ? (authUsername.value || 'admin') : 'admin';
  updateAuthCancelVisibility();

  pendingAuth = {};
  pendingAuth.promise = new Promise((resolve, reject) => {
    pendingAuth.resolve = resolve;
    pendingAuth.reject = reject;
  });

  if (!authDialog.open) {
    authDialog.showModal();
  }
  applyLanguage(authDialog);

  return pendingAuth.promise;
}

function closeAuthDialog() {
  if (authDialog.open) {
    authDialog.close();
  }
  pendingAuth = null;
}

async function refreshAuth() {
  try {
    state.auth = await authApi('/api/auth/status');
  } catch {
    state.auth = null;
  }
  updateWriteSessionState();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function stateLabel(value) {
  return {
    running: 'Activo',
    stopped: 'Parado',
    partial: 'Parcial',
    misconfigured: 'Error',
    empty: 'Sin proyectos',
    mixed: 'Mixto',
    'needs-attention': 'Revisar',
  }[value] ?? value ?? 'Desconocido';
}

function serviceStateClass(service) {
  return String(service.State ?? service.state ?? 'stopped').toLowerCase();
}

function serviceName(service) {
  return service.Service ?? service.service ?? 'service';
}

function serviceStatus(service) {
  return service.Health || service.health || service.Status || service.status || service.State || service.state || '';
}

function urlEntries(project) {
  return Object.entries(project.urls ?? {}).filter(([, url]) => Boolean(url));
}

function primaryUrl(project) {
  const urls = project.urls ?? {};
  return urls[project.activeMode] ?? urls.traefik ?? urls.localhost ?? Object.values(urls).find(Boolean);
}

function percent(value) {
  return `${Math.round(Number(value ?? 0) * 100)}%`;
}

function recipeDefinition(recipeId) {
  return (state.system?.recipes ?? []).find((recipe) => recipe.id === recipeId) ?? null;
}

function normalizeRootPath(value) {
  const text = String(value ?? '').trim();
  if (!text || text === '/' || /^[A-Za-z]:[\\/]?$/u.test(text)) {
    return text;
  }
  return text.replace(/[\\/]+$/u, '');
}

function isPathWithinRoot(value, root) {
  const text = String(value ?? '').trim();
  const normalizedRoot = normalizeRootPath(root);
  if (!text || !normalizedRoot) {
    return false;
  }
  if (normalizedRoot === '/') {
    return text.startsWith('/');
  }
  if (text === normalizedRoot) {
    return true;
  }
  return text.startsWith(`${normalizedRoot}/`) || text.startsWith(`${normalizedRoot}\\`);
}

function compactPath(value) {
  const text = String(value ?? '');
  const root = state.summary?.root;
  if (isPathWithinRoot(text, root)) {
    const normalizedRoot = normalizeRootPath(root);
    return `.${text.slice(normalizedRoot.length) || '/'}`;
  }
  return text;
}

function compactOptionalPath(value) {
  const text = String(value ?? '').trim();
  return text ? compactPath(text) : 'No configurado';
}

function looksAbsolutePath(value) {
  const text = String(value ?? '').trim();
  return text.startsWith('/') || text.startsWith('\\\\') || /^[A-Za-z]:[\\/]/u.test(text);
}

function compactSensitivePath(value) {
  const text = String(value ?? '').trim();
  if (!text) {
    return 'No configurado';
  }

  const compacted = compactPath(text);
  if (compacted !== text) {
    return compacted;
  }

  return looksAbsolutePath(text) ? 'Ruta externa oculta' : text;
}

function domId(...parts) {
  return parts
    .filter((part) => part !== undefined && part !== null)
    .join('-')
    .replace(/[^A-Za-z0-9_-]+/gu, '-');
}

function diagnosticProbeLabel(value) {
  if (value === undefined || value === null) {
    return 'Sin ejecutar';
  }

  return value === false ? 'Omitidos en portal' : 'CLI completo';
}

function confidenceTone(value) {
  const score = Number(value ?? 0);
  if (score >= 0.9) {
    return 'high';
  }
  if (score >= 0.75) {
    return 'medium';
  }
  return 'low';
}

function riskTone(value) {
  return {
    none: 'running',
    low: 'running',
    medium: 'partial',
    high: 'misconfigured',
  }[value] ?? 'stopped';
}

function capabilityLabel(value) {
  return {
    api: 'API',
    env: '.env',
    go: 'Go',
    hmr: 'HMR',
    localhost: 'Localhost',
    logs: 'Logs',
    mailpit: 'Mailpit',
    python: 'Python',
    scan: 'Scan',
    start: 'Arrancar',
    status: 'Status',
    stop: 'Parar',
    traefik: 'Traefik',
    vite: 'Vite',
  }[value] ?? value;
}

function renderSummary() {
  const summary = state.summary;
  const projects = state.allProjects.length ? state.allProjects : state.projects;
  const byState = summary?.projectsByState ?? {};
  const attention = attentionItems().length;
  const traefikState = state.system?.traefik?.state ?? 'unknown';
  const services = summary?.services ?? { total: 0, running: 0, unhealthy: 0 };

  summaryEl.innerHTML = [
    metricCard('Proyectos', summary?.totalProjects ?? projects.length, `${byState.running ?? 0} activos`, 'running'),
    metricCard('Atencion', attention, attention ? `${attention} items` : 'Todo tranquilo', attention ? 'partial' : 'running'),
    metricCard('Servicios', `${services.running}/${services.total}`, `${services.unhealthy ?? 0} no saludables`, services.unhealthy ? 'partial' : 'running'),
    metricCard('Traefik', stateLabel(traefikState), 'Puerto 80 y red web', traefikState),
  ].join('');
}

function metricCard(label, value, note, tone) {
  return `
    <article class="metric-card" data-tone="${escapeHtml(tone)}">
      <span class="metric-label">${escapeHtml(label)}</span>
      <span class="metric-value">${escapeHtml(value)}</span>
      <span class="metric-note">${escapeHtml(note)}</span>
    </article>
  `;
}

function scrollViewIntoPlace(panel) {
  if (!panel) {
    return;
  }
  const topbar = $('.topbar');
  const topbarStyle = topbar ? window.getComputedStyle(topbar) : null;
  const stickyOffset = topbarStyle?.position === 'sticky'
    ? Math.ceil(topbar.getBoundingClientRect().height) + 12
    : 0;
  const top = Math.max(0, panel.getBoundingClientRect().top + window.scrollY - stickyOffset);
  window.scrollTo({ top, behavior: 'auto' });
}

function setView(view, options = {}) {
  const nextView = viewPanels.some((panel) => panel.dataset.viewPanel === view) ? view : 'projects';
  const wasCurrentView = state.currentView === nextView;
  state.currentView = nextView;
  safeStorageSet('stackdesk.currentView', nextView);
  for (const panel of viewPanels) {
    panel.classList.toggle('is-active', panel.dataset.viewPanel === nextView);
  }
  for (const button of navButtons) {
    button.setAttribute('aria-pressed', String(button.dataset.viewTarget === nextView));
  }
  if (!options.silent && !wasCurrentView) {
    const panel = viewPanels.find((item) => item.dataset.viewPanel === nextView);
    scrollViewIntoPlace(panel);
  }
}

function renderSystem() {
  const system = state.system ?? {};
  const traefik = system.traefik ?? {};
  const portal = system.portal ?? {};
  const externalPorts = system.docker?.externalPublishedPorts;
  const externalPortsCard = renderExternalDockerPorts(externalPorts);
  const attentionCount = attentionItems().length;

  systemPanel.innerHTML = `
    <div class="system-header">
      <div>
        <h2>Infraestructura</h2>
        <p>${escapeHtml(summaryLine(traefik, portal, externalPorts, attentionCount))}</p>
      </div>
      <div class="system-actions">
        ${systemLink('Traefik', traefik.urls?.dashboard ?? 'http://traefik.test/dashboard/')}
        ${systemLink('Portal', portal.urls?.traefik ?? 'https://stackdesk.test')}
        ${systemLink('Fallback', portal.urls?.fallback ?? portal.urls?.localhost ?? 'http://127.0.0.1:7777')}
        <button class="button secondary" data-system-action="glossary" type="button">Glosario</button>
        <button class="button secondary" data-system-action="environment-detail" type="button">Entorno</button>
      </div>
    </div>
    <div class="system-status-strip">
      <span class="status-badge ${escapeHtml(traefik.state ?? 'stopped')}">Traefik ${escapeHtml(stateLabel(traefik.state))}</span>
      <span class="status-badge running">Portal activo</span>
      <span class="status-badge ${escapeHtml((externalPorts?.count ?? 0) ? 'partial' : 'running')}">${escapeHtml(externalPorts?.count ?? 0)} puertos externos</span>
      <span class="status-badge ${escapeHtml(attentionCount ? 'partial' : 'running')}">${escapeHtml(attentionCount)} avisos</span>
    </div>
    <div class="infra-grid ${externalPortsCard ? 'has-ports' : 'no-ports'}">
      <div class="infra-stack infra-stack-main">
        ${renderRecoveryCenter()}
        ${renderWorkspaceHealth()}
      </div>
      ${externalPortsCard ? `<div class="infra-stack infra-stack-ports">${externalPortsCard}</div>` : ''}
      <div class="infra-stack infra-stack-attention">
        ${renderAttentionList()}
      </div>
    </div>
  `;
}

function renderAttentionRail() {
  if (!attentionRail) {
    return;
  }

  const items = attentionItems();
  const recovery = state.recovery;
  const autoRecovery = recovery?.autoRecovery ?? state.system?.portal?.operations?.autoRecovery ?? null;
  const externalPorts = state.system?.docker?.externalPublishedPorts;
  const groupedItems = groupedAttentionItems(items);
  const visibleItems = groupedItems.slice(0, 5);

  attentionRail.innerHTML = `
    <div class="rail-card rail-head-card" data-tone="${escapeHtml(items.length ? 'partial' : 'running')}">
      <div>
        <span class="eyebrow">Atención ahora</span>
        <strong>${escapeHtml(items.length ? `${items.length} acciones` : 'Sin incidencias')}</strong>
      </div>
      <button class="button secondary tiny" data-view-target="actions" type="button">Ver todo</button>
    </div>
    ${visibleItems.length ? `
      <div class="rail-list">
        ${visibleItems.map((item) => `
          <article class="rail-item" data-tone="${escapeHtml(item.tone)}">
            <span>${escapeHtml(item.category ?? 'Aviso')}</span>
            <strong>${escapeHtml(item.title)}</strong>
            <small>${escapeHtml(item.detail)}</small>
            ${renderActionCenterButtons(item)}
          </article>
        `).join('')}
      </div>
    ` : `
      <div class="rail-empty">
        <strong>Workspace limpio</strong>
        <span>No hay acciones pendientes en el inventario actual.</span>
      </div>
    `}
    <div class="rail-card">
      <span class="eyebrow">Recovery</span>
      <strong>${escapeHtml(recovery?.summary?.recoverableCount ?? 0)} recuperables</strong>
      <small>${escapeHtml(autoRecovery?.enabled ? `Auto cada ${formatDurationMs(autoRecovery.intervalMs)}` : 'Manual por defecto')}</small>
      <div class="rail-actions">
        <button class="button secondary tiny" data-system-action="recovery-refresh" type="button">Analizar</button>
        <button class="button secondary tiny" data-system-action="recovery-config" type="button">Configurar</button>
      </div>
    </div>
    <div class="rail-card">
      <span class="eyebrow">Docker</span>
      <strong>${escapeHtml(externalPorts?.count ?? 0)} puertos externos</strong>
      <small>${escapeHtml(externalPorts?.ok === false ? 'Docker sin lectura' : 'Fuera del registro StackDesk')}</small>
      <button class="button secondary tiny" data-system-action="environment-detail" type="button">Entorno</button>
    </div>
  `;
  applyLanguage(attentionRail);
}

function groupedAttentionItems(items) {
  const grouped = [];
  const projectGroups = new Map();

  for (const item of items) {
    if (!item.projectId) {
      grouped.push(item);
      continue;
    }

    let group = projectGroups.get(item.projectId);
    if (!group) {
      group = {
        ...item,
        details: [],
        hints: [],
        count: 0,
      };
      projectGroups.set(item.projectId, group);
      grouped.push(group);
    }

    group.count += 1;
    group.details.push(item.detail);
    if (item.hint) {
      group.hints.push(item.hint);
    }
    if (item.tone === 'misconfigured') {
      group.tone = 'misconfigured';
    }
    if (attentionActionPriority(item) < attentionActionPriority(group)) {
      group.action = item.action;
      group.systemAction = item.systemAction;
      group.actionLabel = item.actionLabel;
    }
  }

  return grouped.map((item) => {
    if (!item.count || item.count <= 1) {
      return item;
    }
    const details = [...new Set(item.details)].slice(0, 3);
    const extra = item.count > details.length ? ` · +${item.count - details.length} mas` : '';
    return {
      ...item,
      detail: `${details.join(' · ')}${extra}`,
      hint: [...new Set(item.hints)].join(' · '),
    };
  });
}

function attentionActionPriority(item) {
  return {
    verify: 1,
    recover: 2,
    detail: 3,
  }[item.action] ?? (item.systemAction ? 2 : 4);
}

function renderRecoveryCenter() {
  const recovery = state.recovery;
  const autoRecovery = recovery?.autoRecovery ?? state.system?.portal?.operations?.autoRecovery ?? null;
  if (!recovery) {
    return `
      <div class="ops-card recovery-panel" data-state="stopped">
        <div class="ops-card-head">
          <strong>Recovery Center</strong>
          <span class="status-badge stopped">Sin plan</span>
        </div>
        <p>Analiza el workspace para detectar stacks parados o parciales.</p>
        ${renderAutoRecoverySummary(autoRecovery)}
      <div class="doctor-actions">
        <button class="button secondary" data-system-action="recovery-refresh" type="button">Analizar</button>
        <button class="button secondary" data-system-action="recovery-config" type="button">Configurar auto</button>
      </div>
      </div>
    `;
  }

  const actions = recovery.actions ?? [];
  const recoverable = recoverableRecoveryActions(recovery);
  const tone = recoverable.length ? 'partial' : 'running';
  return `
    <div class="ops-card recovery-panel" data-state="${escapeHtml(tone)}">
      <div class="ops-card-head">
        <strong>Recovery Center</strong>
        <span class="status-badge ${escapeHtml(tone)}">${escapeHtml(recoverable.length)} recuperables</span>
      </div>
      ${renderAutoRecoverySummary(autoRecovery)}
      ${actions.length ? `
        <div class="attention-list compact">
          ${actions.slice(0, 4).map((action) => `
            <div class="attention-item" data-tone="${escapeHtml(action.recoverable === false ? 'stopped' : 'partial')}">
              <strong>${escapeHtml(action.name ?? action.id)}</strong>
              <span>${escapeHtml((action.issues ?? [action.title]).join(' '))}</span>
            </div>
          `).join('')}
          ${actions.length > 4 ? `<span class="project-meta">+${escapeHtml(actions.length - 4)} mas</span>` : ''}
        </div>
      ` : '<p>No hay acciones de recuperacion pendientes.</p>'}
      <div class="doctor-actions">
        <button class="button secondary" data-system-action="recovery-refresh" type="button">Reanalizar</button>
        <button class="button secondary" data-system-action="recovery-config" type="button">Configurar auto</button>
        <button class="button primary" data-system-action="recovery-run" type="button" ${recoverable.length ? '' : 'disabled aria-disabled="true"'}>Recuperar workspace</button>
      </div>
    </div>
  `;
}

function renderAutoRecoverySummary(autoRecovery) {
  if (!autoRecovery) {
    return '';
  }
  const enabled = Boolean(autoRecovery.enabled);
  const blocked = Boolean(autoRecovery.readOnlyBlocked);
  const tone = enabled && !blocked ? 'running' : blocked ? 'stopped' : 'neutral';
  const label = blocked ? 'Auto bloqueado' : enabled ? 'Auto activo' : 'Auto manual';
  const details = blocked
    ? 'El portal esta en modo solo lectura; la autorecuperacion configurada no ejecutara acciones.'
    : enabled
      ? `Autorecuperacion configurada cada ${formatDurationMs(autoRecovery.intervalMs)}.`
      : 'Autorecuperacion desactivada; Recovery solo ejecuta acciones manuales.';
  const last = autoRecovery.lastResultSummary
    ? `Ultimo ciclo: ${autoRecovery.lastResultSummary.executedCount ?? 0} acciones, ${autoRecovery.lastResultSummary.failedCount ?? 0} fallos.`
    : autoRecovery.nextRunAt
      ? `Proximo ciclo: ${new Date(autoRecovery.nextRunAt).toLocaleTimeString()}.`
      : '';
  return `
    <div class="auto-recovery-status" data-state="${escapeHtml(tone)}">
      <span class="status-badge ${escapeHtml(tone === 'neutral' ? 'stopped' : tone)}">${escapeHtml(label)}</span>
      <span>${escapeHtml(details)}</span>
      ${last ? `<small>${escapeHtml(last)}</small>` : ''}
    </div>
  `;
}

function formatDurationMs(value) {
  const ms = Number(value);
  if (!Number.isFinite(ms) || ms <= 0) {
    return '60s';
  }
  if (ms < 60_000) {
    return `${Math.round(ms / 1000)}s`;
  }
  const minutes = ms / 60_000;
  return Number.isInteger(minutes) ? `${minutes}m` : `${minutes.toFixed(1)}m`;
}

function currentAutoRecoveryStatus() {
  return state.recovery?.autoRecovery
    ?? state.system?.portal?.operations?.autoRecovery
    ?? {
      enabled: false,
      intervalMs: 60_000,
      startDelayMs: 15_000,
      source: 'default',
    };
}

function summaryLine(traefik, portal, externalPorts, attentionCount) {
  const external = externalPorts?.ok === false ? 'Docker sin lectura' : `${externalPorts?.count ?? 0} puertos externos`;
  return `Traefik ${stateLabel(traefik.state)} · portal ${stateLabel(portal.state)} · ${external} · ${attentionCount} avisos`;
}

function renderExternalDockerPorts(runtime) {
  if (!runtime) {
    return '';
  }

  if (!runtime.ok) {
    return `
      <div class="ops-card docker-port-panel" data-state="partial">
        <div class="ops-card-head">
          <strong>Puertos Docker externos</strong>
          <span class="status-badge partial">Sin lectura</span>
        </div>
        <p>${escapeHtml(runtime.error ?? 'Docker no disponible')}</p>
      </div>
    `;
  }

  const ports = runtime.ports ?? [];
  if (!ports.length) {
    return `
      <div class="ops-card docker-port-panel" data-state="clear">
        <div class="ops-card-head">
          <strong>Puertos Docker externos</strong>
          <span class="status-badge running">0</span>
        </div>
        <p>No hay puertos publicados por contenedores fuera del registro de StackDesk.</p>
      </div>
    `;
  }

  const visible = ports.slice(0, 4);
  return `
    <div class="ops-card docker-port-panel" data-state="active">
      <div class="ops-card-head">
        <strong>Puertos Docker externos</strong>
        <span class="status-badge partial">${escapeHtml(runtime.count ?? ports.length)}</span>
      </div>
      <div class="docker-port-list">
        ${visible.map((port) => `
          <span class="docker-port-chip" title="${escapeHtml(targetPortLabel(port))}">
            <strong>${escapeHtml(hostPortLabel(port))}</strong>
            <span>${escapeHtml(compactContainerLabel(port))}</span>
          </span>
        `).join('')}
      </div>
      ${(runtime.count ?? ports.length) > visible.length ? `<p>+${escapeHtml((runtime.count ?? ports.length) - visible.length)} mas. Detalle completo en Entorno.</p>` : ''}
    </div>
  `;
}

function hostPortLabel(port) {
  const host = port.host && !['0.0.0.0', '::'].includes(String(port.host)) ? `${port.host}:` : ':';
  return `${host}${port.publishedPort}`;
}

function containerLabel(port) {
  const owner = port.composeProject ? `${port.composeProject}/${port.service ?? port.container}` : port.container;
  return owner || 'contenedor Docker';
}

function compactContainerLabel(port) {
  const label = containerLabel(port);
  return label.length > 24 ? `${label.slice(0, 21)}...` : label;
}

function targetPortLabel(port) {
  return `${port.container ?? 'container'} -> ${port.targetPort}/${port.protocol ?? 'tcp'}`;
}

function doctorTone(report) {
  if (!report) {
    return state.doctorError ? 'misconfigured' : 'stopped';
  }
  if ((report.summary?.failedErrors ?? 0) > 0) {
    return 'misconfigured';
  }
  if ((report.summary?.failedWarnings ?? 0) > 0) {
    return 'partial';
  }
  return report.ok ? 'running' : 'partial';
}

function doctorNeedsAttention(report) {
  return !report?.ok || (report.summary?.failedWarnings ?? 0) > 0;
}

function renderWorkspaceHealth() {
  const report = state.doctor;
  const tone = doctorTone(report);
  const summary = report?.summary ?? {};
  const nextActions = (report?.nextActions ?? []).slice(0, 4);
  const hostProbes = report?.environment?.diagnostics?.hostProbes;
  const status = state.doctorLoading
    ? 'Comprobando'
    : report
      ? (doctorNeedsAttention(report) ? 'Revisar' : 'Listo')
      : 'Sin ejecutar';

  return `
    <div class="ops-card doctor-panel" data-state="${escapeHtml(tone)}">
      <div class="ops-card-head">
        <strong>Diagnostico</strong>
        <span class="status-badge ${escapeHtml(state.doctorLoading ? 'partial' : tone)}">${escapeHtml(status)}</span>
      </div>
      ${report ? `
        <div class="doctor-metrics">
          ${doctorMetric('Checks', summary.total ?? 0, 'total')}
          ${doctorMetric('Errores', summary.failedErrors ?? 0, 'error')}
          ${doctorMetric('Warnings', summary.failedWarnings ?? 0, 'warning')}
        </div>
        <p>${hostProbes === false ? 'Diagnostico del portal sin probes de puerto/DNS ni herramientas del host.' : 'Diagnostico completo del host.'}</p>
        ${nextActions.length ? `
          <div class="attention-list">
            ${nextActions.map((item) => `
              <div class="attention-item" data-tone="${escapeHtml(item.severity === 'error' ? 'misconfigured' : 'partial')}">
                <strong>${escapeHtml(item.id)}</strong>
                <span>${escapeHtml(item.hint ?? item.message)}</span>
              </div>
            `).join('')}
          </div>
        ` : '<p>Sin acciones pendientes en este diagnostico.</p>'}
      ` : `
        <p>${state.doctorError ? escapeHtml(state.doctorError) : 'Ejecuta una comprobacion operativa cuando algo no cuadre.'}</p>
      `}
      <div class="doctor-actions">
        <button class="button secondary" data-system-action="doctor" type="button" ${state.doctorLoading ? 'disabled aria-disabled="true"' : ''}>
          ${state.doctorLoading ? 'Comprobando...' : 'Comprobar'}
        </button>
        ${report ? '<button class="button ghost" data-system-action="doctor-detail" type="button">Ver reporte</button>' : ''}
      </div>
    </div>
  `;
}

function doctorMetric(label, value, tone) {
  return `
    <div class="doctor-metric" data-tone="${escapeHtml(tone)}">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
    </div>
  `;
}

function projectInsights(project) {
  const insights = [];
  const evidence = verificationEvidenceFor(project);
  const services = project.services ?? [];
  const serviceSummary = project.serviceSummary ?? {};
  const serviceTotal = serviceSummary.total ?? services.length;
  const activeUrl = primaryUrl(project);
  const backupCount = project.backupSummary?.count ?? 0;

  if (project.state === 'misconfigured') {
    insights.push(projectInsight('critical', 'Setup incompleto', 'Revisa manifest, compose o permisos antes de arrancar.', true));
  } else if (project.state === 'partial') {
    insights.push(projectInsight('warning', 'Arranque parcial', 'Hay servicios que no estan en estado esperado.', true));
  } else if (project.state === 'running') {
    insights.push(projectInsight('ok', 'Stack activo', activeUrl ? 'Listo para abrir y verificar.' : 'Activo, pero sin URL principal.'));
  } else {
    insights.push(projectInsight('neutral', 'Parado', 'Listo para arrancar cuando lo necesites.'));
  }

  if (project.modeStatus?.matches === false) {
    insights.push(projectInsight('warning', 'Modo desalineado', `Detectado ${project.modeStatus.detectedMode ?? 'custom'} frente a ${project.activeMode}.`, true));
  }

  if (hasHostPortExposure(project)) {
    insights.push(projectInsight(
      'warning',
      'Puertos host activos',
      hostPortExposureInsightDetail(project),
      hostPortExposureNeedsAttention(project),
    ));
  }

  if (hasLocalhostPortConflicts(project)) {
    insights.push(projectInsight(
      'warning',
      'Localhost ocupado',
      localhostPortConflictInsightDetail(project),
      true,
    ));
  }

  if ((serviceSummary.unhealthy ?? 0) > 0) {
    insights.push(projectInsight('critical', 'Servicios unhealthy', `${serviceSummary.unhealthy} servicios reportan health negativo.`, true));
  } else if (serviceTotal === 0) {
    insights.push(projectInsight('neutral', 'Sin contenedores', 'Compose no esta exponiendo servicios ahora mismo.'));
  }

  if (!activeUrl && ['running', 'partial'].includes(project.state)) {
    insights.push(projectInsight('warning', 'Sin URL principal', 'No hay ruta Traefik o localhost lista para abrir.', true));
  }

  if (evidence) {
    if (evidence.failed > 0) {
      insights.push(projectInsight('critical', 'HTTP con fallos', `${evidence.failed} URLs no respondieron en la ultima verificacion.`, true));
    } else if (evidence.skipped > 0) {
      insights.push(projectInsight('warning', 'HTTP parcial', `${evidence.skipped} checks omitidos en la ultima verificacion.`));
    } else if (evidence.total > 0) {
      insights.push(projectInsight('ok', 'HTTP verificado', `${evidence.ok}/${evidence.total} URLs alcanzables.`));
    }
  } else if (activeUrl && project.state === 'running') {
    insights.push(projectInsight('warning', 'Sin verificacion HTTP', 'Pulsa Verificar para probar las URLs configuradas.'));
  }

  if (backupCount > 0) {
    insights.push(projectInsight('ok', 'Backups disponibles', `${backupCount} snapshots registrados.`));
  } else {
    insights.push(projectInsight('warning', 'Sin backups', 'Crea un snapshot antes de tocar configuracion.'));
  }

  return insights.sort((left, right) => insightRank(left) - insightRank(right));
}

function verificationEvidenceFor(project) {
  const evidence = state.verificationEvidence.get(project.id);
  if (!evidence) {
    return persistedVerificationEvidence(project);
  }
  if (evidence.signature && evidence.signature !== verificationSignature(project)) {
    return persistedVerificationEvidence(project);
  }
  return evidence;
}

function persistedVerificationEvidence(project) {
  const summary = project.verificationSummary;
  if (!summary) {
    return null;
  }
  return {
    total: summary.total ?? 0,
    ok: summary.ok ?? 0,
    skipped: summary.skipped ?? 0,
    failed: summary.failed ?? Math.max(0, (summary.total ?? 0) - (summary.ok ?? 0) - (summary.skipped ?? 0)),
    checkedAtLabel: 'persistida',
    persisted: true,
  };
}

function verificationSignature(project) {
  return JSON.stringify({
    activeMode: project.activeMode ?? null,
    state: project.state ?? null,
    urls: urlEntries(project),
  });
}

function projectInsight(tone, title, detail, attention = false) {
  return { tone, title, detail, attention };
}

function hasHostPortExposure(project) {
  const exposure = project?.hostPortExposure;
  return project?.activeMode === 'traefik'
    && ['running', 'partial'].includes(project?.state)
    && exposure?.ok === false
    && (exposure.directHostPorts?.length ?? 0) > 0;
}

function hostPortExposureNeedsAttention(project) {
  const ports = project?.hostPortExposure?.directHostPorts ?? [];
  return ports.some((port) => !isLoopbackExposureHost(port.host));
}

function isLoopbackExposureHost(host) {
  return ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(String(host ?? '').trim().toLowerCase());
}

function hostPortExposureInsightDetail(project) {
  const summary = hostPortExposureSummary(project);
  if (hostPortExposureNeedsAttention(project)) {
    return `Traefik sigue como principal; también queda publicado directamente ${summary}.`;
  }
  return `Traefik sigue como principal; también queda directo ${summary} como fallback localhost.`;
}

function hostPortExposureSummary(project) {
  const ports = project?.hostPortExposure?.directHostPorts ?? [];
  const visible = ports.slice(0, 3).map((port) => {
    const host = String(port.host ?? '').trim();
    return host && !isLoopbackExposureHost(host) ? `${host}:${port.publishedPort}` : `:${port.publishedPort}`;
  }).join(', ');
  const extra = (project?.hostPortExposure?.count ?? ports.length) - ports.slice(0, 3).length;
  return `${visible}${extra > 0 ? ` y ${extra} más` : ''}`;
}

function hasLocalhostPortConflicts(project) {
  return (project?.localhostPortConflicts?.count ?? 0) > 0
    && project?.localhostPortConflicts?.state === 'external-conflicts';
}

function localhostPortConflictInsightDetail(project) {
  const conflicts = project?.localhostPortConflicts?.conflicts ?? [];
  const visible = [...new Set(conflicts.map((conflict) => `:${conflict.port}`))].slice(0, 4).join(', ');
  const extra = (project?.localhostPortConflicts?.count ?? conflicts.length) - conflicts.slice(0, 3).length;
  return `Cambiar a localhost chocaría con ${visible}${extra > 0 ? ` y ${extra} más` : ''}.`;
}

function insightRank(item) {
  return {
    critical: 0,
    warning: 1,
    neutral: 2,
    ok: 3,
  }[item.tone] ?? 4;
}

function renderProjectInsights(project, options = {}) {
  const limit = options.limit ?? 2;
  const insights = projectInsights(project);
  const visible = insights.slice(0, limit);

  return `
    <div class="project-insights" data-density="${escapeHtml(options.density ?? 'compact')}">
      ${visible.map((item) => `
        <div class="insight-item" data-tone="${escapeHtml(item.tone)}">
          <strong>${escapeHtml(item.title)}</strong>
          <span>${escapeHtml(item.detail)}</span>
        </div>
      `).join('')}
      ${insights.length > visible.length ? `<span class="project-meta">+${escapeHtml(insights.length - visible.length)} senales mas</span>` : ''}
    </div>
  `;
}

function attentionItems() {
  const items = [];
  const traefikState = state.system?.traefik?.state ?? 'unknown';
  const recoveryActions = recoverableRecoveryActions(state.recovery);

  for (const action of recoveryActions) {
    const project = action.projectId ? projectById(action.projectId) : null;
    items.push({
      tone: 'partial',
      category: 'Recovery',
      title: project?.name ?? action.name ?? action.projectId ?? 'Workspace',
      detail: action.title ?? 'Recuperacion disponible',
      hint: (action.issues ?? [action.summary, action.reason]).filter(Boolean).join(' · '),
      projectId: action.projectId ?? null,
      action: action.projectId ? 'recover' : null,
      systemAction: action.projectId ? null : 'recovery-run',
      actionLabel: 'Recuperar',
    });
  }

  if (traefikState !== 'running') {
    items.push({
      tone: 'partial',
      category: 'Infra',
      title: 'Traefik',
      detail: 'Las rutas .test esperan a la infraestructura.',
      hint: 'Arranca Traefik y la red web compartida.',
      systemAction: 'infra-start',
      actionLabel: 'Arrancar',
    });
  }

  for (const project of state.allProjects.length ? state.allProjects : state.projects) {
    for (const insight of projectInsights(project).filter((item) => item.attention)) {
      items.push({
        tone: insight.tone === 'critical' ? 'misconfigured' : 'partial',
        category: 'Proyecto',
        title: project.name ?? project.id,
        detail: insight.title,
        hint: insight.detail,
        projectId: project.id,
        action: projectAttentionAction(insight, project),
        actionLabel: projectAttentionActionLabel(insight, project),
      });
    }
  }

  for (const action of (state.doctor?.nextActions ?? []).slice(0, 6)) {
    items.push({
      tone: action.severity === 'error' ? 'misconfigured' : 'partial',
      category: 'Diagnostico',
      title: action.id ?? 'Doctor',
      detail: action.message ?? 'Revision pendiente',
      hint: action.hint ?? action.message,
      systemAction: 'doctor-detail',
      actionLabel: 'Ver reporte',
    });
  }

  const externalPorts = state.system?.docker?.externalPublishedPorts;
  if ((externalPorts?.count ?? 0) > 0) {
    items.push({
      tone: 'partial',
      category: 'Docker',
      title: 'Puertos externos',
      detail: `${externalPorts.count} puertos publicados fuera del registro.`,
      hint: 'Revisa si pertenecen a proyectos no registrados o a servicios auxiliares.',
      systemAction: 'environment-detail',
      actionLabel: 'Entorno',
    });
  }

  return items;
}

function projectAttentionAction(insight, project) {
  if (insight.title === 'HTTP con fallos' || insight.title === 'Sin verificacion HTTP') {
    return 'verify';
  }
  if (insight.title === 'Arranque parcial' || project.state === 'partial' || project.state === 'stopped') {
    return 'recover';
  }
  return 'detail';
}

function projectAttentionActionLabel(insight, project) {
  if (insight.title === 'HTTP con fallos' || insight.title === 'Sin verificacion HTTP') {
    return 'Verificar';
  }
  if (insight.title === 'Arranque parcial' || project.state === 'partial' || project.state === 'stopped') {
    return 'Recuperar';
  }
  return 'Detalle';
}

function renderAttentionList() {
  const rawItems = attentionItems();
  const items = groupedAttentionItems(rawItems);
  const visibleItems = items.slice(0, 4);

  if (!rawItems.length) {
    return `
      <div class="ops-card attention-panel" data-state="clear">
        <div class="ops-card-head">
          <strong>Atencion</strong>
          <span class="status-badge running">Limpio</span>
        </div>
        <p>Sin incidencias en el inventario actual.</p>
      </div>
    `;
  }

  return `
    <div class="ops-card attention-panel" data-state="active">
      <div class="ops-card-head">
        <strong>Atencion</strong>
        <span class="status-badge partial">${escapeHtml(rawItems.length)} items</span>
      </div>
      <div class="action-center-list compact">
        ${visibleItems.map((item) => `
          <div class="action-center-item" data-tone="${escapeHtml(item.tone)}">
            <span class="action-kind">${escapeHtml(item.category ?? 'Aviso')}</span>
            <strong>${escapeHtml(item.title)}</strong>
            <span title="${escapeHtml(item.hint ?? item.detail)}">${escapeHtml(item.detail)}</span>
            ${renderActionCenterButtons(item)}
          </div>
        `).join('')}
        ${items.length > visibleItems.length ? `<span class="project-meta">+${escapeHtml(items.length - visibleItems.length)} mas</span>` : ''}
      </div>
      <div class="doctor-actions">
        <button class="button secondary" data-system-action="action-center" type="button">Ver todo</button>
      </div>
    </div>
  `;
}

function renderActionCenterButtons(item) {
  if (item.projectId && item.action) {
    return `
      <div class="action-center-actions">
        <button class="button secondary tiny" data-action="${escapeHtml(item.action)}" data-id="${escapeHtml(item.projectId)}" type="button">${escapeHtml(item.actionLabel ?? 'Abrir')}</button>
      </div>
    `;
  }
  if (item.systemAction) {
    return `
      <div class="action-center-actions">
        <button class="button secondary tiny" data-system-action="${escapeHtml(item.systemAction)}" type="button">${escapeHtml(item.actionLabel ?? 'Abrir')}</button>
      </div>
    `;
  }
  return '';
}

function showActionCenter() {
  const rawItems = attentionItems();
  const items = groupedAttentionItems(rawItems);
  detailKicker.textContent = 'Operaciones';
  detailTitle.textContent = 'Atencion';
  detailSubtitle.textContent = rawItems.length ? `${rawItems.length} acciones o revisiones pendientes` : 'Workspace sin incidencias';
  detailBody.innerHTML = `
    <section class="detail-section">
      <h3>Centro de acciones</h3>
      ${items.length ? `
        <div class="action-center-list detail">
          ${items.map((item) => `
            <div class="action-center-item" data-tone="${escapeHtml(item.tone)}">
              <span class="action-kind">${escapeHtml(item.category ?? 'Aviso')}</span>
              <strong>${escapeHtml(item.title)}</strong>
              <span>${escapeHtml(item.detail)}</span>
              ${item.hint ? `<small>${escapeHtml(item.hint)}</small>` : ''}
              ${renderActionCenterButtons(item)}
            </div>
          `).join('')}
        </div>
      ` : '<div class="empty-state">No hay acciones pendientes ahora mismo.</div>'}
    </section>
  `;
  if (!detailDialog.open) {
    detailDialog.showModal();
  }
  applyLanguage(detailDialog);
}

function systemLink(label, url) {
  return `<a class="system-link" href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${escapeHtml(label)}</a>`;
}

function renderProjects() {
  projectsEl.classList.toggle('is-list', state.projectFilters.view === 'list');
  updateProjectFilterPanel();
  if (!state.projects.length) {
    projectsEl.innerHTML = renderEmptyState();
    projectCountEl.innerHTML = renderProjectCountLabel(state.allProjects.length
      ? 'No hay proyectos que coincidan con los filtros.'
      : '0 proyectos registrados.');
    return;
  }

  projectCountEl.innerHTML = renderProjectCountLabel(`${state.projects.length}/${state.allProjects.length || state.projects.length} proyectos visibles.`);
  projectsEl.innerHTML = state.projectFilters.view === 'list'
    ? renderProjectList(state.projects)
    : state.projects.map(renderProjectCard).join('');
}

function hasActiveProjectFilters() {
  return Boolean(
    state.projectFilters.q.trim()
    || state.projectFilters.state
    || state.projectFilters.recipe
    || state.projectFilters.attention,
  );
}

function updateProjectFilterPanel() {
  if (projectFilterSummary) {
    const count = activeFilterLabels().length;
    const label = count === 0 ? 'Sin filtros' : count === 1 ? '1 filtro activo' : `${count} filtros activos`;
    projectFilterSummary.textContent = translateCopy(label);
  }

  if (!projectFilterPanel) {
    return;
  }

  const isCompact = window.matchMedia ? window.matchMedia('(max-width: 760px)').matches : false;
  const shouldOpen = !isCompact || hasActiveProjectFilters() || state.projectFilterPanelTouched;
  projectFilterPanel.open = shouldOpen;
}

function renderProjectCountLabel(label) {
  const chips = activeFilterLabels();
  return `
    <span>${escapeHtml(label)}</span>
    ${chips.length ? `<span class="filter-summary">${chips.map((chip) => `<b>${escapeHtml(chip)}</b>`).join('')}</span>` : ''}
  `;
}

function activeFilterLabels() {
  const labels = [];
  if (state.projectFilters.q.trim()) {
    labels.push(`Busqueda: ${state.projectFilters.q.trim()}`);
  }
  if (state.projectFilters.state) {
    labels.push(`Estado: ${stateLabel(state.projectFilters.state)}`);
  }
  if (state.projectFilters.recipe) {
    labels.push(`Receta: ${state.projectFilters.recipe}`);
  }
  if (state.projectFilters.attention) {
    labels.push('Solo atencion');
  }
  return labels;
}

function filteredProjects(projects) {
  const query = state.projectFilters.q.trim().toLowerCase();
  const stateValue = state.projectFilters.state;
  const recipeValue = state.projectFilters.recipe;
  const attentionOnly = state.projectFilters.attention;
  return projects.filter((project) => {
    if (query && !projectSearchText(project).includes(query)) {
      return false;
    }
    if (stateValue && project.state !== stateValue) {
      return false;
    }
    if (recipeValue && project.recipe !== recipeValue) {
      return false;
    }
    if (attentionOnly && !projectHasAttention(project)) {
      return false;
    }
    return true;
  }).sort((left, right) => Number(projectHasAttention(right)) - Number(projectHasAttention(left))
    || String(left.name ?? left.id).localeCompare(String(right.name ?? right.id)));
}

function projectSearchText(project) {
  return [
    project.id,
    project.name,
    project.recipe,
    project.type,
    project.activeMode,
    project.path,
    ...Object.values(project.urls ?? {}),
  ].filter(Boolean).join(' ').toLowerCase();
}

function projectHasAttention(project) {
  return projectInsights(project).some((insight) => insight.attention || insight.tone === 'critical');
}

function refreshRecipeFilterOptions(projects) {
  if (!projectRecipeFilter) {
    return;
  }
  const selected = projectRecipeFilter.value;
  const recipes = [...new Set(projects.map((project) => project.recipe).filter(Boolean))].sort();
  projectRecipeFilter.innerHTML = [
    '<option value="">Todas las recetas</option>',
    ...recipes.map((recipe) => `<option value="${escapeHtml(recipe)}">${escapeHtml(recipe)}</option>`),
  ].join('');
  projectRecipeFilter.value = recipes.includes(selected) ? selected : '';
  state.projectFilters.recipe = projectRecipeFilter.value;
}

function applyProjectFiltersFromControls() {
  state.projectFilters.q = projectSearchInput?.value ?? '';
  state.projectFilters.state = projectStateFilter?.value ?? '';
  state.projectFilters.recipe = projectRecipeFilter?.value ?? '';
  state.projectFilters.attention = Boolean(projectAttentionFilter?.checked);
  if (hasActiveProjectFilters()) {
    state.projectFilterPanelTouched = true;
  }
  state.projects = filteredProjects(state.allProjects);
  renderProjects();
  applyLanguage(projectsEl);
}

function renderProjectList(projects) {
  return `
    <div class="project-list-table" role="table" aria-label="Lista operativa de proyectos">
      <div class="project-list-row project-list-head" role="row">
        <span role="columnheader">Proyecto</span>
        <span role="columnheader">Estado</span>
        <span role="columnheader">URL</span>
        <span role="columnheader">HTTP</span>
        <span role="columnheader">Backup</span>
        <span role="columnheader">Acciones</span>
      </div>
      ${projects.map(renderProjectListRow).join('')}
    </div>
  `;
}

function renderProjectListRow(project) {
  const activeUrl = primaryUrl(project);
  const services = project.serviceSummary ?? {};
  const evidence = project.verificationSummary;
  const backup = project.backupSummary;
  const leadingInsight = projectInsights(project).find((insight) => insight.attention || insight.tone === 'critical' || insight.tone === 'warning')
    ?? projectInsights(project)[0];
  const projectName = project.name ?? project.id;
  return `
    <div class="project-list-row" role="row" data-state="${escapeHtml(project.state)}">
      <span role="cell">
        <span class="cell-label">Proyecto</span>
        <strong>${escapeHtml(projectName)}</strong>
        <small>${escapeHtml(project.id)} · ${escapeHtml(project.recipe ?? project.type)} · ${escapeHtml(project.activeMode)} · ${escapeHtml(services.running ?? 0)}/${escapeHtml(services.total ?? 0)} servicios</small>
        ${leadingInsight ? `<small class="list-insight" data-tone="${escapeHtml(leadingInsight.tone)}">${escapeHtml(leadingInsight.title)} · ${escapeHtml(leadingInsight.detail)}</small>` : ''}
      </span>
      <span role="cell"><span class="cell-label">Estado</span><b class="status-badge ${escapeHtml(project.state)}">${escapeHtml(stateLabel(project.state))}</b></span>
      <span role="cell" class="list-url"><span class="cell-label">URL</span>${activeUrl ? `<a href="${escapeHtml(activeUrl)}" target="_blank" rel="noreferrer">${escapeHtml(activeUrl.replace(/^https?:\/\//, ''))}</a>` : '<span>Sin URL</span>'}</span>
      <span role="cell"><span class="cell-label">HTTP</span>${evidence ? `${escapeHtml(evidence.ok)}/${escapeHtml(evidence.total)} ok` : 'Sin evidencia'}</span>
      <span role="cell"><span class="cell-label">Backup</span>${backup?.count ? `${escapeHtml(backup.count)} · ${escapeHtml(formatRelativeTime(backup.latestAt))}` : 'Sin backup'}</span>
      <span role="cell" class="row-actions compact-actions">
        <span class="cell-label">Acciones</span>
        ${activeUrl ? `<a class="button primary tiny" href="${escapeHtml(activeUrl)}" target="_blank" rel="noreferrer" aria-label="${escapeHtml(`Abrir ${projectName}`)}">Abrir</a>` : actionButton(project, 'start', 'Arrancar', 'primary tiny')}
        ${actionButton(project, 'verify', 'Verificar', 'secondary tiny')}
        <button class="button secondary tiny" data-action="logs" data-id="${escapeHtml(project.id)}" type="button" aria-label="${escapeHtml(`Logs de ${projectName}`)}">Logs</button>
        <button class="button secondary tiny" data-action="detail" data-id="${escapeHtml(project.id)}" type="button" aria-label="${escapeHtml(`Detalle de ${projectName}`)}">Detalle</button>
      </span>
    </div>
  `;
}

function formatRelativeTime(value) {
  if (!value) {
    return 'nunca';
  }
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) {
    return 'fecha desconocida';
  }
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
  if (seconds < 60) {
    return 'ahora';
  }
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) {
    return `${minutes}m`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 48) {
    return `${hours}h`;
  }
  return `${Math.round(hours / 24)}d`;
}

function renderEmptyState() {
  if (state.allProjects.length) {
    return `
      <section class="empty-workspace">
        <div class="empty-hero">
          <span class="eyebrow">Filtros</span>
          <h3>No hay proyectos visibles.</h3>
          <p>Ajusta busqueda, estado, receta o el filtro de atencion.</p>
        </div>
      </section>
    `;
  }
  const root = state.summary?.root ?? state.system?.registry?.root ?? 'Workspace';
  const recipes = state.system?.recipes?.length ?? 0;
  const traefikState = state.system?.traefik?.state ?? 'unknown';
  const portalUrl = state.system?.portal?.urls?.fallback ?? 'http://127.0.0.1:7777';

  return `
    <section class="empty-workspace">
      <div class="empty-hero">
        <span class="eyebrow">Workspace limpio</span>
        <h3>Listo para conectar el primer stack local.</h3>
        <p>${escapeHtml(compactPath(root))}</p>
      </div>
      <div class="empty-facts">
        ${emptyFact('Traefik', stateLabel(traefikState), '.test routes', traefikState)}
        ${emptyFact('Portal', 'Activo', portalUrl.replace(/^https?:\/\//, ''), 'running')}
        ${emptyFact('Recetas', recipes, 'Compose, Node, Python, Go, Sail', 'running')}
      </div>
      <div class="empty-actions">
        <button class="button primary" data-empty-action="focus-scan" type="button">Añadir proyecto</button>
        <button class="button secondary" data-empty-action="refresh" type="button">Refrescar estado</button>
      </div>
    </section>
  `;
}

function emptyFact(label, value, note, tone) {
  return `
    <div class="empty-fact" data-tone="${escapeHtml(tone)}">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `;
}

function renderProjectCard(project) {
  const services = project.services ?? [];
  const users = project.demoUsers ?? [];
  const summary = project.serviceSummary ?? {};
  const activeUrl = primaryUrl(project);
  const evidence = verificationEvidenceFor(project);
  const titleId = domId('project-title', project.id);

  return `
    <article class="project-card" data-state="${escapeHtml(project.state)}" aria-labelledby="${escapeHtml(titleId)}">
      <div class="project-head">
        <div class="project-title">
          <h3 id="${escapeHtml(titleId)}">${escapeHtml(project.name)}</h3>
          <div class="project-meta">
            <span>${escapeHtml(project.id)}</span>
            <span>${escapeHtml(project.recipe ?? project.type)}</span>
            <span>${escapeHtml(project.activeMode)}</span>
            <span>${escapeHtml(summary.running ?? 0)}/${escapeHtml(summary.total ?? services.length)} servicios</span>
          </div>
        </div>
        <span class="status-badge ${escapeHtml(project.state)}">${escapeHtml(stateLabel(project.state))}</span>
      </div>

      <div class="url-list">
        ${urlEntries(project).map(([label, url]) => `
          <a class="url-button" href="${escapeHtml(url)}" target="_blank" rel="noreferrer">
            <strong>${escapeHtml(label)}</strong>
            <span>${escapeHtml(url.replace(/^https?:\/\//, ''))}</span>
          </a>
        `).join('')}
      </div>

      <div class="project-card-summary">
        <span>${escapeHtml(summary.running ?? 0)}/${escapeHtml(summary.total ?? services.length)} servicios activos</span>
        <span>${escapeHtml(project.backupSummary?.count ?? 0)} copias</span>
        <span>${escapeHtml(users.length)} usuarios demo</span>
        ${project.modeStatus && !project.modeStatus.matches ? `<span>modo desalineado</span>` : ''}
      </div>

      ${renderProjectInsights(project, { limit: 2 })}
      ${renderVerificationEvidence(evidence)}

      <div class="project-footer">
        <div class="row-actions primary-actions">
          ${primaryProjectAction(project, activeUrl)}
          ${project.state === 'partial' || project.state === 'stopped' ? actionButton(project, 'recover', 'Recuperar', 'primary') : ''}
        </div>
        <div class="row-actions secondary-actions">
          ${actionButton(project, 'verify', 'Verificar', 'secondary')}
          <button class="button secondary" data-action="logs" data-id="${escapeHtml(project.id)}" type="button" aria-label="${escapeHtml(`Logs de ${project.name ?? project.id}`)}">Logs</button>
          <button class="button secondary" data-action="detail" data-id="${escapeHtml(project.id)}" type="button" aria-label="${escapeHtml(`Detalle y acciones de ${project.name ?? project.id}`)}">Detalle</button>
        </div>
        ${activeUrl ? `<span class="project-meta">Principal: ${escapeHtml(activeUrl)}</span>` : ''}
      </div>
    </article>
  `;
}

function renderCardServiceOverview(project) {
  const services = project.services ?? [];
  const summary = project.serviceSummary ?? {};
  const total = summary.total ?? services.length;
  const running = summary.running ?? services.filter((service) => serviceStateClass(service) === 'running').length;
  const unhealthy = summary.unhealthy ?? services.filter((service) => /unhealthy/iu.test(serviceStatus(service))).length;
  const visible = services.slice(0, 4);

  return `
    <div class="service-overview" data-tone="${escapeHtml(unhealthy > 0 ? 'misconfigured' : (running === total && total > 0 ? 'running' : 'partial'))}">
      <div class="service-overview-head">
        <strong>Servicios</strong>
        <span>${escapeHtml(running)}/${escapeHtml(total || services.length)} activos${unhealthy ? ` · ${escapeHtml(unhealthy)} no saludables` : ''}</span>
      </div>
      <div class="service-strip">
        ${visible.map((service) => `
          <span title="${escapeHtml(`${serviceName(service)} · ${serviceStatus(service)}`)}">${escapeHtml(serviceName(service))}</span>
        `).join('') || '<span>sin contenedores</span>'}
        ${services.length > visible.length ? `<span>+${escapeHtml(services.length - visible.length)}</span>` : ''}
      </div>
    </div>
  `;
}

function renderVerificationEvidence(evidence) {
  if (!evidence || evidence.total === 0) {
    return `
      <div class="verify-evidence" data-state="empty">
        <strong>Verificacion HTTP</strong>
        <span>${evidence ? 'Sin URLs verificables.' : 'Sin comprobacion reciente. Verificar prueba las URLs con curl y guarda evidencia en esta sesion.'}</span>
      </div>
    `;
  }

  const details = [
    evidence.skipped ? `${evidence.skipped} skip` : null,
    evidence.failed ? `${evidence.failed} fallos` : null,
    evidence.failed || evidence.skipped ? null : 'Todo alcanzable',
  ].filter(Boolean).join(' · ');

  return `
      <div class="verify-evidence" data-state="${escapeHtml(evidence.ok === evidence.total ? 'ok' : 'attention')}">
      <strong>${escapeHtml(evidence.ok)}/${escapeHtml(evidence.total)} HTTP ok</strong>
      <span>${escapeHtml(details)} · ${escapeHtml(evidence.checkedAtLabel)} · ${escapeHtml(evidence.persisted ? 'historial persistente' : 'evidencia de sesion')}</span>
    </div>
  `;
}

function summarizeVerification(checks, project = null) {
  const total = checks.length;
  const ok = checks.filter((item) => item.ok).length;
  const skipped = checks.filter((item) => item.skipped).length;
  const failed = total - ok - skipped;

  return {
    total,
    ok,
    skipped,
    failed,
    checkedAt: new Date().toISOString(),
    checkedAtLabel: new Date().toLocaleTimeString(),
    signature: project ? verificationSignature(project) : null,
  };
}

function renderDemoUsers(users = [], projectId = null) {
  return users.map((user, index) => {
    const credential = revealedDemoCredential(projectId, index);
    return `
    <div class="user-card">
      <strong>${escapeHtml(user.role ?? 'Demo')}</strong>
      <span>${escapeHtml(user.email ?? 'sin email')}</span>
      <span class="credential-state ${escapeHtml(userCredentialTone(user, credential))}">
        ${escapeHtml(userCredentialLabel(user, credential))}
      </span>
      <small>${escapeHtml(userCredentialSource(user, credential))}</small>
    </div>
  `;
  }).join('') || '<span class="project-meta">Sin usuarios registrados</span>';
}

function renderDemoUsersNote(projectId = null) {
  const revealed = projectId ? state.demoCredentials.has(projectId) : false;
  return `
    <p class="users-note">
      Solo son credenciales demo declaradas en StackDesk; no se escanea la base de datos ni se listan usuarios reales. ${revealed ? 'Passwords visibles solo en esta sesion del navegador.' : 'Los passwords solo se revelan con rol admin o token local.'}
    </p>
  `;
}

function renderDemoCredentialButton(project) {
  const users = project.demoUsers ?? [];
  if (!users.some((user) => user.hasPassword)) {
    return '';
  }
  const revealed = state.demoCredentials.has(project.id);
  const disabledReason = revealed ? '' : projectWriteActionBlockReason('reveal-demo-credentials');
  return `
    <button class="button ghost tiny" data-action="${revealed ? 'hide-demo-credentials' : 'reveal-demo-credentials'}" data-id="${escapeHtml(project.id)}" type="button" ${disabledReason ? 'disabled aria-disabled="true"' : ''} title="${escapeHtml(disabledReason)}" aria-label="${escapeHtml(`${revealed ? 'Ocultar' : 'Revelar'} passwords demo de ${project.name ?? project.id}`)}">
      ${revealed ? 'Ocultar passwords' : 'Revelar passwords'}
    </button>
  `;
}

function revealedDemoCredential(projectId, index) {
  if (!projectId) {
    return null;
  }
  return state.demoCredentials.get(projectId)?.users?.[index] ?? null;
}

function userCredentialTone(user, credential = null) {
  if (credential?.password) {
    return 'revealed';
  }
  if (user.credentialRef) {
    return 'reference';
  }
  return user.hasPassword ? 'has-secret' : 'empty';
}

function userCredentialLabel(user, credential = null) {
  if (credential?.password) {
    return `Password: ${credential.password}`;
  }
  if (user.credentialRef) {
    return `Referencia: ${user.credentialRef}`;
  }
  return user.hasPassword ? 'Password guardado - oculto' : 'Sin password registrado';
}

function userCredentialSource(user, credential = null) {
  const ref = credential?.credentialRef ?? user.credentialRef;
  const source = credential?.credentialSource ?? user.credentialSource ?? 'metadata local StackDesk';
  return ref ? `Ref: ${ref} · ${source}` : source;
}

function primaryProjectAction(project, activeUrl) {
  if (project.state === 'running' && activeUrl) {
    return `
      <a class="button primary" href="${escapeHtml(activeUrl)}" target="_blank" rel="noreferrer" aria-label="${escapeHtml(`Abrir ${project.name ?? project.id}`)}">
        Abrir
      </a>
    `;
  }

  return actionButton(project, 'start', 'Arrancar', 'primary');
}

function actionButton(project, action, label, tone = 'secondary') {
  const disabledReason = projectActionDisabledReason(project, action);
  const disabled = Boolean(disabledReason);
  return `
    <button
      class="button ${escapeHtml(tone)}"
      data-action="${escapeHtml(action)}"
      data-id="${escapeHtml(project.id)}"
      type="button"
      ${disabled ? 'disabled aria-disabled="true"' : ''}
      aria-label="${escapeHtml(`${label} ${project.name ?? project.id}`)}"
      title="${escapeHtml(disabledReason || actionHint(project, action))}"
    >${escapeHtml(label)}</button>
  `;
}

function isActionDisabled(project, action) {
  return Boolean(projectActionDisabledReason(project, action));
}

function projectActionDisabledReason(project, action) {
  const permissionBlock = projectWriteActionBlockReason(action);
  if (permissionBlock) {
    return permissionBlock;
  }
  const currentState = project?.state;
  if (currentState === 'misconfigured') {
    return ['start', 'restart', 'stop'].includes(action) ? 'No disponible con el estado actual.' : '';
  }
  if (action === 'start') {
    return currentState === 'running' ? 'El proyecto ya esta activo.' : '';
  }
  if (action === 'restart') {
    return currentState === 'stopped' ? 'El proyecto esta parado; usa Arrancar.' : '';
  }
  if (action === 'stop') {
    return currentState === 'stopped' ? 'El proyecto no esta arrancado.' : '';
  }
  if (action === 'switch-traefik' || action === 'switch-localhost' || action === 'switch-traefik-https' || action === 'switch-traefik-http') {
    return '';
  }
  return '';
}

function actionHint(project, action) {
  if (action === 'switch-traefik' || action === 'switch-localhost' || action === 'switch-traefik-https' || action === 'switch-traefik-http') {
    return 'Abre un preview para cambiar o reaplicar el modo.';
  }
  return '';
}

function switchModeFromAction(action) {
  if (action === 'switch-traefik' || action === 'switch-traefik-https' || action === 'switch-traefik-http') {
    return 'traefik';
  }
  if (action === 'switch-localhost') {
    return 'localhost';
  }
  return null;
}

function switchTlsOptionFromAction(action) {
  if (action === 'switch-traefik-https') {
    return true;
  }
  if (action === 'switch-traefik-http') {
    return false;
  }
  return null;
}

function renderAll() {
  if (!hasReadAccess()) {
    renderLockedState(state.lockMessage || 'Inicia sesion para ver el inventario local de StackDesk.');
    return;
  }
  renderSummary();
  renderSystem();
  renderProjects();
  renderAttentionRail();
  const generatedAt = state.summary?.generatedAt ? new Date(state.summary.generatedAt).toLocaleTimeString() : 'ahora';
  statusLineEl.textContent = `${stateLabel(state.summary?.state)} · actualizado ${generatedAt}`;
  refreshMeter.textContent = state.paused ? 'Auto-refresh pausado' : 'Auto-refresh activo';
  refreshMeter.classList.toggle('is-paused', state.paused);
  if (projectViewToggle) {
    projectViewToggle.textContent = state.projectFilters.view === 'list' ? 'Tarjetas' : 'Lista';
    projectViewToggle.setAttribute('aria-pressed', String(state.projectFilters.view === 'list'));
  }
  setView(state.currentView, { silent: true });
  applyLanguage();
}

async function refresh(options = {}) {
  if (state.loading) {
    return;
  }

  if (!hasReadAccess()) {
    renderLockedState('Inicia sesion para ver el inventario local de StackDesk.');
    if (!options.silent) {
      requestAuthAndRefresh();
    }
    return;
  }

  state.loading = true;
  if (!options.silent && !state.projects.length) {
    projectsEl.innerHTML = '<div class="loading-state"><span class="spinner"></span><span>Cargando proyectos...</span></div>';
  }

  try {
    const [overview, recovery] = await Promise.all([
      api('/api/overview'),
      api('/api/recovery').catch((error) => ({ error: error.message, actions: [] })),
    ]);
    state.allProjects = overview.projects ?? [];
    state.recovery = recovery;
    state.projects = filteredProjects(state.allProjects);
    state.summary = overview.summary ?? null;
    state.system = overview.system ?? null;
    state.auth = overview.system?.portal?.auth ?? state.auth;
    state.events = overview.events ?? [];
    refreshRecipeFilterOptions(state.allProjects);
    const projectIds = new Set(state.allProjects.map((project) => project.id));
    for (const projectId of state.verificationEvidence.keys()) {
      if (!projectIds.has(projectId)) {
        state.verificationEvidence.delete(projectId);
      }
    }
    for (const project of state.projects) {
      const evidence = state.verificationEvidence.get(project.id);
      if (evidence?.signature && evidence.signature !== verificationSignature(project)) {
        state.verificationEvidence.delete(project.id);
      }
    }
    unlockSensitiveState();
    renderAll();
    updateWriteSessionState();
  } catch (error) {
    if (error.status === 401 || error.status === 403 || !hasReadAccess()) {
      renderLockedState('Sesion requerida. No se muestran proyectos ni servicios hasta autenticar.');
      return;
    }
    showToast('No se pudo refrescar', error.message, 'error');
    projectsEl.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
  } finally {
    state.loading = false;
  }
}

function showToast(title, message, tone = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast ${tone}`;
  toast.innerHTML = `<strong>${escapeHtml(translateCopy(title))}</strong><span>${escapeHtml(translateCopy(message))}</span>`;
  toastsEl.append(toast);
  window.setTimeout(() => toast.remove(), 4200);
}

function projectById(id) {
  return state.allProjects.find((project) => project.id === id) ?? state.projects.find((project) => project.id === id);
}

const PROJECT_WRITE_ACTION_CAPABILITIES = {
  start: 'project:operate',
  stop: 'project:operate',
  restart: 'project:operate',
  verify: 'project:operate',
  recover: 'project:operate',
  'recover-execute': 'project:operate',
  'switch-traefik': 'project:configure',
  'switch-traefik-http': 'project:configure',
  'switch-traefik-https': 'project:configure',
  'switch-localhost': 'project:configure',
  'apply-switch': 'project:configure',
  'edit-metadata': 'project:configure',
  'apply-remove': 'project:configure',
  'remove-preview': 'project:configure',
  'create-backup': 'project:configure',
  'restore-backup': 'project:configure',
  'apply-metadata': 'project:configure',
  'reveal-demo-credentials': 'credentials:read',
};

const SYSTEM_WRITE_ACTION_CAPABILITIES = {
  'infra-start': 'infra:operate',
  'recovery-execute': 'project:operate',
};

function portalIsReadOnly() {
  return Boolean(state.system?.portal?.security?.readOnly);
}

function currentSessionRole() {
  return state.auth?.session?.role ?? (hasWriteToken() ? 'admin' : null);
}

function hasCapability(capability) {
  if (!capability || capability === 'read') {
    return hasReadAccess();
  }
  const role = currentSessionRole();
  if (role === 'admin') {
    return true;
  }
  const capabilities = state.auth?.capabilities?.[role] ?? [];
  return capabilities.includes(capability);
}

function projectWriteActionBlockReason(action) {
  const capability = PROJECT_WRITE_ACTION_CAPABILITIES[action];
  return writeActionBlockReason(capability);
}

function systemWriteActionBlockReason(action) {
  const capability = SYSTEM_WRITE_ACTION_CAPABILITIES[action];
  return writeActionBlockReason(capability);
}

function writeActionBlockReason(capability) {
  if (!capability) {
    return '';
  }
  if (portalIsReadOnly()) {
    return 'El portal esta en modo solo lectura.';
  }
  if (!hasCapability(capability)) {
    return 'Tu rol no tiene permiso para esta accion.';
  }
  return '';
}

function recoverableRecoveryActions(recovery, projectId = null) {
  return (recovery?.actions ?? [])
    .filter((action) => action.recoverable !== false)
    .filter((action) => !projectId || action.projectId === projectId);
}

async function handleProjectAction(action, id, button) {
  const project = projectById(id);
  const permissionBlock = projectWriteActionBlockReason(action);
  if (permissionBlock) {
    showToast('Accion no disponible', permissionBlock, 'warning');
    return { keepDetail: true };
  }

  if (action === 'reveal-demo-credentials') {
    const payload = await api(`/api/projects/${encodeURIComponent(id)}/demo-credentials`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    state.demoCredentials.set(id, payload);
    renderProjects();
    if (detailDialog.open) {
      showProjectDetail(projectById(id) ?? project);
    }
    showToast('Passwords demo visibles', `${id}: ${payload.users.filter((user) => user.hasPassword).length} credenciales declaradas`);
    return { keepDetail: true };
  }

  if (action === 'hide-demo-credentials') {
    state.demoCredentials.delete(id);
    renderProjects();
    if (detailDialog.open) {
      showProjectDetail(projectById(id) ?? project);
    }
    showToast('Passwords ocultos', `${id}: credenciales demo ocultas`);
    return { keepDetail: true };
  }

  if (action === 'detail') {
    showProjectDetail(project);
    return;
  }

  if (action === 'edit-metadata') {
    showProjectDetail(project, {
      title: 'Editar metadata',
      content: renderMetadataEditor(project),
    });
    return { keepDetail: true };
  }

  if (action === 'apply-metadata') {
    const updates = metadataUpdatesFromDetail(project);
    const plan = await api(`/api/projects/${encodeURIComponent(id)}/metadata-preview`, {
      method: 'POST',
      body: JSON.stringify(updates),
    });
    const ok = window.confirm(`Actualizar metadata de ${project.name ?? id}: ${plan.summary?.updateCount ?? 0} cambios, ${plan.summary?.commandCount ?? 0} comandos. Se creara backup antes de escribir.`);
    if (!ok) {
      return { keepDetail: true };
    }
    await api(`/api/projects/${encodeURIComponent(id)}/metadata`, {
      method: 'POST',
      body: JSON.stringify(updates),
    });
    showToast('Metadata actualizada', `${id}: configuracion guardada`);
    await refresh({ silent: true });
    showProjectDetail(projectById(id) ?? project);
    return { keepDetail: true };
  }

  if (action === 'logs') {
    const result = await api(`/api/projects/${encodeURIComponent(id)}/logs?tail=220`);
    state.projectLogs.set(id, {
      payload: result,
      filters: { service: '', tail: 220, q: '', level: 'all' },
    });
    showProjectDetail(project, {
      title: 'Logs',
      content: renderLogsViewer(project, state.projectLogs.get(id)),
      focused: true,
    });
    return { keepDetail: true };
  }

  if (action === 'refresh-logs') {
    const filters = readLogFiltersFromDetail(id);
    const query = new URLSearchParams({ tail: String(filters.tail) });
    if (filters.service) {
      query.set('service', filters.service);
    }
    const result = await api(`/api/projects/${encodeURIComponent(id)}/logs?${query}`);
    state.projectLogs.set(id, { payload: result, filters });
    showProjectDetail(project, {
      title: 'Logs',
      content: renderLogsViewer(project, state.projectLogs.get(id)),
      focused: true,
    });
    return { keepDetail: true };
  }

  if (action === 'verify') {
    const result = await api(`/api/projects/${encodeURIComponent(id)}/verify`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const evidence = summarizeVerification(result, project);
    state.verificationEvidence.set(id, evidence);
    renderAll();
    showProjectDetail(project, {
      title: 'Verificacion HTTP',
      content: renderChecks(result),
      focused: true,
    });
    showToast('Verificacion completada', `${id}: ${evidence.ok}/${evidence.total} ok`);
    return;
  }

  if (action === 'recover') {
    await showRecoveryPreview({ projectId: id });
    return { keepDetail: true };
  }

  if (action === 'recover-execute') {
    button?.classList.add('is-loading');
    const payload = await api(`/api/projects/${encodeURIComponent(id)}/recover`, {
      method: 'POST',
      body: JSON.stringify({ dryRun: false }),
    });
    const failed = (payload.results ?? []).filter((result) => !result.ok).length;
    showToast(failed ? 'Recuperacion con avisos' : 'Recuperacion completada', `${id}: ${payload.results?.length ?? 0} acciones`);
    await refresh({ silent: true });
    showProjectDetail(projectById(id) ?? project, {
      title: 'Recovery ejecutado',
      content: renderRecoveryExecutionResult(payload),
      focused: true,
    });
    return { keepDetail: true };
  }

  if (action === 'create-backup') {
    const label = window.prompt('Etiqueta del backup', 'manual');
    if (label === null) {
      return { keepDetail: true };
    }
    button?.classList.add('is-loading');
    const payload = await api(`/api/projects/${encodeURIComponent(id)}/backups`, {
      method: 'POST',
      body: JSON.stringify({ label: label.trim() || 'manual' }),
    });
    state.backupHistory.delete(id);
    showToast('Backup creado', `${id}: ${payload.backup?.fileCount ?? 0} archivos guardados`);
    await refresh({ silent: true });
    if (detailDialog.open) {
      showProjectDetail(projectById(id) ?? project);
    }
    return { keepDetail: true };
  }

  if (action === 'restore-backup') {
    const backupId = button?.dataset?.backupId;
    if (!backupId) {
      throw new Error('Backup no seleccionado.');
    }
    const expected = project?.id ?? id;
    const typed = window.prompt(`Restaurar ${backupId} copiara archivos de configuracion sobre el proyecto. Se creara un backup pre-restore antes. Escribe ${expected} para continuar.`);
    if (typed !== expected) {
      throw new Error('Restauracion cancelada o confirmacion incorrecta.');
    }
    button?.classList.add('is-loading');
    const payload = await api(`/api/projects/${encodeURIComponent(id)}/backups/${encodeURIComponent(backupId)}/restore`, {
      method: 'POST',
      body: JSON.stringify({ confirm: expected }),
    });
    state.verificationEvidence.delete(id);
    state.backupHistory.delete(id);
    showToast('Backup restaurado', `${id}: ${payload.restoredFiles?.length ?? 0} archivos restaurados`);
    await refresh({ silent: true });
    if (detailDialog.open) {
      showProjectDetail(projectById(id) ?? project);
    }
    return { keepDetail: true };
  }

  if (action === 'switch-traefik' || action === 'switch-localhost' || action === 'switch-traefik-https' || action === 'switch-traefik-http') {
    const mode = switchModeFromAction(action);
    const tlsOption = switchTlsOptionFromAction(action);
    const tlsQuery = tlsOption === null ? '' : (tlsOption ? '&https=1' : '&http=1');
    const [plan, startPlan] = await Promise.all([
      api(`/api/projects/${encodeURIComponent(id)}/switch-preview?mode=${encodeURIComponent(mode)}&start=0${tlsQuery}`),
      api(`/api/projects/${encodeURIComponent(id)}/switch-preview?mode=${encodeURIComponent(mode)}&start=1${tlsQuery}`),
    ]);
    showProjectDetail(project, {
      title: tlsOption === null ? `Preview cambio a ${mode}` : `Preview ${tlsOption ? 'HTTPS' : 'HTTP'} en Traefik`,
      content: renderSwitchPreview(project, mode, plan, startPlan, { https: tlsOption }),
      focused: true,
    });
    return { keepDetail: true };
  }

  if (action === 'remove-preview') {
    const plan = await api(`/api/projects/${encodeURIComponent(id)}/remove-preview`);
    showProjectDetail(project, {
      title: 'Preview desregistrar',
      content: renderRemovePreview(project, plan),
      focused: true,
    });
    return { keepDetail: true };
  }

  if (action === 'apply-remove') {
    const expected = project?.id ?? id;
    const typed = window.prompt(`Escribe ${expected} para desregistrar este proyecto de StackDesk. No se borraran archivos, contenedores ni volumenes.`);
    if (typed !== expected) {
      throw new Error('Confirmacion cancelada o incorrecta.');
    }

    button?.classList.add('is-loading');
    const previewDigest = button?.dataset?.previewDigest;
    await api(`/api/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: JSON.stringify({ previewDigest }),
    });
    state.verificationEvidence.delete(id);
    state.backupHistory.delete(id);
    state.demoCredentials.delete(id);
    if (detailDialog.open) {
      detailDialog.close();
    }
    showToast('Proyecto desregistrado', `${id}: ya no aparece en el inventario de StackDesk`);
    await refresh({ silent: true });
    return;
  }

  if (action === 'apply-switch') {
    const mode = button?.dataset?.mode;
    const start = button?.dataset?.start === 'true';
    const previewDigest = button?.dataset?.previewDigest;
    const https = button?.dataset?.https === 'true' ? true : undefined;
    const http = button?.dataset?.http === 'true' ? true : undefined;
    button?.classList.add('is-loading');
    state.verificationEvidence.delete(id);
    await api(`/api/projects/${encodeURIComponent(id)}/switch`, {
      method: 'POST',
      body: JSON.stringify({ mode, start, previewDigest, https, http }),
    });
    const schemeCopy = https === true ? ' con HTTPS' : (http === true ? ' con HTTP' : '');
    showToast('Modo actualizado', start ? `${id} ahora usa ${mode}${schemeCopy} y se arrancara` : `${id} ahora usa ${mode}${schemeCopy}`);
    await refresh({ silent: true });
    return;
  }

  button?.classList.add('is-loading');
  if (['start', 'stop', 'restart'].includes(action)) {
    state.verificationEvidence.delete(id);
  }
  await api(`/api/projects/${encodeURIComponent(id)}/${action}`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
  showToast('Accion completada', `${id}: ${action}`);
  await refresh({ silent: true });
}

function showProjectDetail(project, extra = null) {
  if (!project) {
    return;
  }

  detailKicker.textContent = project.activeMode ?? 'Proyecto';
  detailTitle.textContent = extra?.title ? `${extra.title}: ${project.name ?? project.id}` : project.name ?? project.id;
  detailSubtitle.textContent = `${compactOptionalPath(project.path)} · ${stateLabel(project.state)}`;
  const projectDom = domId('project-detail', project.id);

  if (extra?.focused) {
    detailBody.innerHTML = renderFocusedProjectDetail(project, extra, projectDom);
    if (!detailDialog.open) {
      detailDialog.showModal();
    }
    applyLanguage(detailDialog);
    return;
  }

  detailBody.innerHTML = `
    <nav class="detail-nav" aria-label="Secciones del proyecto">
      <a href="#${projectDom}-summary">Resumen</a>
      <a href="#${projectDom}-health">Salud</a>
      <a href="#${projectDom}-backups">Backups</a>
      <a href="#${projectDom}-activity">Actividad</a>
      <a href="#${projectDom}-config">Config</a>
      <a href="#${projectDom}-danger">Registro</a>
    </nav>
    <section class="detail-section" id="${projectDom}-summary">
      <h3>Resumen</h3>
      <div class="detail-grid">
        ${field('Estado', stateLabel(project.state))}
        ${field('Modo', project.activeMode)}
        ${field('Traefik HTTPS', project.https ? 'Activo' : 'No activo')}
        ${field('Receta', project.recipe ?? project.type)}
        ${field('Estrategia', project.modeStrategy ?? 'legacy-override')}
        ${field('Modo aplicado', project.modeStatus?.matches ? 'Sincronizado' : project.modeStatus?.reason ?? 'Sin comprobar')}
        ${field('Compose project', project.composeProject)}
        ${field('Compose file', project.composeFile ?? 'compose.yaml')}
        ${field('Servicio app', project.appService)}
        ${field('Ruta', compactOptionalPath(project.path))}
        ${field('URL principal', primaryUrl(project) ?? 'Sin URL')}
      </div>
      <div class="dialog-action-row">
        ${primaryProjectAction(project, primaryUrl(project))}
        ${actionButton(project, 'verify', 'Verificar', 'secondary')}
        <button class="button secondary" data-action="logs" data-id="${escapeHtml(project.id)}" type="button">Logs</button>
        ${project.state === 'partial' || project.state === 'stopped' ? actionButton(project, 'recover', 'Recuperar', 'primary') : ''}
        ${actionButton(project, 'restart', 'Reiniciar', 'secondary')}
        ${actionButton(project, 'stop', 'Parar', 'danger')}
      </div>
    </section>
    <section class="detail-section" id="${projectDom}-health">
      <h3>Salud y modo</h3>
      <p class="section-copy">La verificacion HTTP ejecuta comprobaciones seguras contra las URLs configuradas del proyecto. No modifica contenedores ni archivos; guarda evidencia persistente sanitizada en el workspace.</p>
      <div class="dialog-action-row">
        ${actionButton(project, 'edit-metadata', 'Editar metadata', 'secondary')}
        ${actionButton(project, 'switch-traefik', 'Preview Traefik', 'secondary')}
        ${project.https ? actionButton(project, 'switch-traefik-http', 'Preview HTTP', 'secondary') : actionButton(project, 'switch-traefik-https', 'Preview HTTPS', 'secondary')}
        ${actionButton(project, 'switch-localhost', 'Preview Localhost', 'secondary')}
      </div>
      ${renderProjectInsights(project, { limit: 6, density: 'detail' })}
      ${renderVerificationEvidence(verificationEvidenceFor(project))}
      ${renderHostPortExposure(project)}
      ${renderLocalhostPortConflicts(project)}
    </section>
    <section class="detail-section" id="${projectDom}-backups">
      <h3>Backups</h3>
      <p class="section-copy">Los backups son snapshots de archivos de configuracion que StackDesk puede tocar: .env, Compose, override, Vite config y dev.project.yaml. No incluyen bases de datos ni volumenes Docker.</p>
      <div class="dialog-action-row">
        ${actionButton(project, 'create-backup', 'Crear backup ahora', 'primary')}
      </div>
      <div id="backup-history" data-project-id="${escapeHtml(project.id)}">
        ${renderBackupHistory(project, state.backupHistory.get(project.id))}
      </div>
    </section>
    <section class="detail-section" id="${projectDom}-activity">
      <h3>Actividad</h3>
      <p class="section-copy">Linea de tiempo de acciones registradas por StackDesk para este proyecto, con actor, resultado y duracion cuando esta disponible.</p>
      <div id="project-activity" data-project-id="${escapeHtml(project.id)}">
        ${renderProjectActivity(project, state.projectActivity.get(project.id))}
      </div>
    </section>
    <section class="detail-section" id="${projectDom}-config">
      <h3>URLs</h3>
      <div class="url-list">
        ${urlEntries(project).map(([label, url]) => `<a class="url-button" href="${escapeHtml(url)}" target="_blank" rel="noreferrer"><strong>${escapeHtml(label)}</strong><span>${escapeHtml(url)}</span></a>`).join('')}
      </div>
    </section>
    <section class="detail-section">
      <h3>Servicios</h3>
      <div class="service-list">
        ${(project.services ?? []).map((service) => `
          <div class="service-pill ${escapeHtml(serviceStateClass(service))}">
            <strong>${escapeHtml(serviceName(service))}</strong>
            <span>${escapeHtml(serviceStatus(service))}</span>
          </div>
        `).join('')}
      </div>
    </section>
    <section class="detail-section">
      <h3>Usuarios demo</h3>
      <div class="users-detail-head">
        ${renderDemoCredentialButton(project)}
      </div>
      ${renderDemoUsersNote(project.id)}
      <div class="user-list">
        ${renderDemoUsers(project.demoUsers ?? [], project.id)}
      </div>
    </section>
    <section class="detail-section danger-zone" id="${projectDom}-danger">
      <h3>Registro</h3>
      <p class="users-note">Desregistrar solo quita este proyecto del inventario de StackDesk. No para contenedores, no borra archivos y no elimina volumenes Docker.</p>
      <div class="dialog-action-row">
        ${actionButton(project, 'remove-preview', 'Preview desregistrar', 'danger')}
      </div>
    </section>
    ${extra ? `<section class="detail-section"><h3>${escapeHtml(extra.title)}</h3>${extra.content}</section>` : ''}
  `;
  if (!detailDialog.open) {
    detailDialog.showModal();
  }
  applyLanguage(detailDialog);
  loadBackupHistory(project.id);
  loadProjectActivity(project.id);
}

function renderFocusedProjectDetail(project, extra, projectDom) {
  return `
    <nav class="detail-nav" aria-label="Secciones del proyecto">
      <a href="#${projectDom}-task">Tarea</a>
      <a href="#${projectDom}-summary">Resumen</a>
      <a href="#${projectDom}-health">Salud</a>
    </nav>
    <section class="detail-section focused-task" id="${projectDom}-task">
      <div class="focused-task-head">
        <span class="eyebrow">Flujo enfocado</span>
        <h3>${escapeHtml(extra.title ?? 'Tarea')}</h3>
      </div>
      ${extra.content}
    </section>
    <section class="detail-section focused-summary" id="${projectDom}-summary">
      <h3>Contexto del proyecto</h3>
      <div class="detail-grid">
        ${field('Estado', stateLabel(project.state))}
        ${field('Modo', project.activeMode)}
        ${field('Receta', project.recipe ?? project.type)}
        ${field('URL principal', primaryUrl(project) ?? 'Sin URL')}
        ${field('Compose project', project.composeProject)}
        ${field('Ruta', compactOptionalPath(project.path))}
      </div>
      <div class="dialog-action-row">
        ${primaryProjectAction(project, primaryUrl(project))}
        <button class="button secondary" data-action="detail" data-id="${escapeHtml(project.id)}" type="button">Detalle completo</button>
        ${actionButton(project, 'verify', 'Verificar', 'secondary')}
        <button class="button secondary" data-action="logs" data-id="${escapeHtml(project.id)}" type="button">Logs</button>
        ${project.state === 'partial' || project.state === 'stopped' ? actionButton(project, 'recover', 'Recuperar', 'primary') : ''}
      </div>
    </section>
    <section class="detail-section focused-summary" id="${projectDom}-health">
      <h3>Salud reciente</h3>
      ${renderProjectInsights(project, { limit: 4, density: 'detail' })}
      ${renderVerificationEvidence(verificationEvidenceFor(project))}
    </section>
  `;
}

function field(label, value) {
  return `
    <div class="field">
      <span class="field-label">${escapeHtml(label)}</span>
      <span class="field-value">${escapeHtml(value)}</span>
    </div>
  `;
}

function renderMetadataEditor(project) {
  const urls = project.urls ?? {};
  const ports = project.localhostPorts ?? {};
  const demoUsers = project.demoUsers ?? [];
  return `
    <form class="metadata-editor" data-project-id="${escapeHtml(project.id)}">
      <label>
        <span class="field-label">Nombre</span>
        <input data-metadata-field="name" value="${escapeHtml(project.name ?? project.id)}">
      </label>
      <div class="metadata-grid">
        ${metadataInput('URL Traefik', 'url:traefik', urls.traefik)}
        ${metadataInput('URL localhost', 'url:localhost', urls.localhost)}
        ${metadataInput('URL Mailpit', 'url:mailpit', urls.mailpit)}
        ${metadataInput('Puerto app', 'port:app', ports.app)}
        ${metadataInput('Puerto Vite', 'port:vite', ports.vite)}
        ${metadataInput('Puerto Mailpit', 'port:mailpit', ports.mailpit)}
      </div>
      <label>
        <span class="field-label">Usuarios demo</span>
        <textarea data-metadata-field="demoUsers" rows="5">${escapeHtml(demoUsers.map((user) => [
          user.email ?? '',
          user.role ?? 'Demo',
          user.credentialRef ?? user['passwordRef'] ?? '',
        ].join(' | ')).join('\n'))}</textarea>
      </label>
      <p class="users-note">Formato usuarios: email | rol | referencia. No se aceptan passwords crudos desde este editor.</p>
      <div class="dialog-action-row">
        ${actionButton(project, 'apply-metadata', 'Previsualizar y guardar', 'primary')}
        <button class="button ghost" data-action="detail" data-id="${escapeHtml(project.id)}" type="button">Cancelar</button>
      </div>
    </form>
  `;
}

function metadataInput(label, field, value = '') {
  return `
    <label>
      <span class="field-label">${escapeHtml(label)}</span>
      <input data-metadata-field="${escapeHtml(field)}" value="${escapeHtml(value ?? '')}">
    </label>
  `;
}

function metadataUpdatesFromDetail(project) {
  const form = detailBody.querySelector('.metadata-editor');
  if (!form) {
    throw new Error('Editor de metadata no encontrado.');
  }
  const value = (field) => form.querySelector(`[data-metadata-field="${field}"]`)?.value?.trim() ?? '';
  const urls = {
    ...project.urls,
    traefik: value('url:traefik'),
    localhost: value('url:localhost'),
    mailpit: value('url:mailpit'),
  };
  const localhostPorts = {
    ...project.localhostPorts,
    app: value('port:app'),
    vite: value('port:vite'),
    mailpit: value('port:mailpit'),
  };
  const demoUsers = value('demoUsers').split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [email = '', role = 'Demo', credentialRef = ''] = line.split('|').map((part) => part.trim());
      return { email, role, credentialRef };
    });
  return {
    name: value('name'),
    urls,
    localhostPorts,
    demoUsers,
  };
}

function renderChecks(checks) {
  return `
    <div class="result-table">
      ${checks.map((check) => `
        <div class="result-row">
          <strong>${escapeHtml(check.label)}</strong>
          <span>${escapeHtml(check.url)}${check.skipped ? ` · ${escapeHtml(check.output)}` : ''}</span>
          <span class="${check.ok ? 'result-ok' : 'result-fail'}">${check.skipped ? 'skip' : check.statusCode ?? 'fail'}</span>
        </div>
      `).join('')}
    </div>
  `;
}

async function showRecoveryPreview(options = {}) {
  const projectId = options.projectId ?? null;
  const project = projectId ? projectById(projectId) : null;
  if (!state.recovery || state.recovery.error) {
    state.recovery = await api('/api/recovery');
    renderSystem();
  }

  const actions = recoverableRecoveryActions(state.recovery, projectId);
  const commands = recoveryCommandsFor(state.recovery, actions);
  detailKicker.textContent = projectId ? 'Recovery proyecto' : 'Recovery workspace';
  detailTitle.textContent = project ? `Preview recovery: ${project.name ?? project.id}` : 'Preview recovery workspace';
  detailSubtitle.textContent = `${actions.length} acciones · ${commands.length} comandos · ejecucion manual`;
  detailBody.innerHTML = renderRecoveryPreview(state.recovery, { projectId, project });
  if (!detailDialog.open) {
    detailDialog.showModal();
  }
  applyLanguage(detailDialog);
}

function renderRecoveryPreview(recovery, options = {}) {
  const projectId = options.projectId ?? null;
  const project = options.project ?? null;
  const actions = recoverableRecoveryActions(recovery, projectId);
  const commands = recoveryCommandsFor(recovery, actions);
  const warnings = recovery?.warnings ?? [];
  const ready = recovery?.ready !== false && actions.length > 0;
  const target = project ? (project.name ?? project.id) : 'workspace';
  const projectExecuteBlock = project ? projectWriteActionBlockReason('recover-execute') : '';
  const workspaceExecuteBlock = project ? '' : systemWriteActionBlockReason('recovery-execute');
  const executeButton = projectId
    ? `<button class="button primary" data-action="recover-execute" data-id="${escapeHtml(projectId)}" type="button" ${ready && !projectExecuteBlock ? '' : 'disabled aria-disabled="true"'} title="${escapeHtml(projectExecuteBlock)}">Ejecutar recovery</button>`
    : `<button class="button primary" data-system-action="recovery-execute" type="button" ${ready && !workspaceExecuteBlock ? '' : 'disabled aria-disabled="true"'} title="${escapeHtml(workspaceExecuteBlock)}">Ejecutar recovery</button>`;
  const secondaryButton = projectId
    ? `<button class="button ghost" data-action="detail" data-id="${escapeHtml(projectId)}" type="button">Detalle completo</button>`
    : '<button class="button secondary" data-system-action="recovery-refresh" type="button">Reanalizar</button>';

  return `
    <div class="recovery-preview">
      <div class="switch-preview-copy">
        <span class="eyebrow">Preview sin cambios</span>
        <p>StackDesk recuperara ${escapeHtml(target)} con las acciones pendientes del plan actual. Usa docker compose up -d para servicios faltantes y no borra volumenes ni ejecuta down -v.</p>
      </div>
      <div class="plan-metrics">
        ${planMetric('Acciones', actions.length, projectId ? 'del proyecto' : 'del workspace')}
        ${planMetric('Comandos', commands.length, 'docker compose up -d')}
        ${planMetric('Riesgo', recovery?.risk ?? recovery?.summary?.risk ?? 'bajo', 'sin borrar datos')}
        ${planMetric('Modo', recovery?.dryRun === false ? 'Ejecucion' : 'Manual', 'requiere confirmar')}
      </div>
      <div class="recovery-action-list">
        ${actions.length ? actions.map((action) => `
          <div class="attention-item" data-tone="partial">
            <strong>${escapeHtml(action.name ?? action.title ?? action.id)}</strong>
            <span>${escapeHtml([action.projectId, action.summary, action.reason].filter(Boolean).join(' · '))}</span>
          </div>
        `).join('') : '<p class="users-note">No hay acciones recuperables para este alcance.</p>'}
      </div>
      ${commands.length ? `<pre class="recovery-command-list">${escapeHtml(commands.join('\n'))}</pre>` : ''}
      ${warnings.length ? `<div class="warning-list">${warnings.map((warning) => `<span class="notice">${escapeHtml(warning)}</span>`).join('')}</div>` : ''}
      <div class="switch-preview-actions">
        ${executeButton}
        ${secondaryButton}
      </div>
    </div>
  `;
}

function recoveryCommandsFor(recovery, actions) {
  const scopedCommands = actions.map((action) => recoveryCommandText(action.command)).filter(Boolean);
  const fallbackCommands = (recovery?.commands ?? []).map(recoveryCommandText).filter(Boolean);
  return [...new Set((scopedCommands.length ? scopedCommands : fallbackCommands))];
}

function recoveryCommandText(entry) {
  const command = Array.isArray(entry) ? entry : entry?.command;
  if (Array.isArray(command)) {
    return command.join(' ');
  }
  return typeof command === 'string' ? command : '';
}

function renderRecoveryExecutionResult(payload = {}) {
  const results = payload.results ?? [];
  const actions = payload.actions ?? [];
  const rows = results.length
    ? results.map((result) => ({
      label: result.projectId ?? result.id ?? result.actionId ?? 'workspace',
      detail: recoveryCommandText(result.command) || result.summary || result.error || result.output || 'Accion ejecutada',
      ok: result.ok !== false,
    }))
    : actions.map((action) => ({
      label: action.projectId ?? action.id ?? 'workspace',
      detail: action.summary || action.reason || recoveryCommandText(action.command) || 'Accion ejecutada',
      ok: true,
    }));

  return `
    <div class="result-table">
      ${rows.length ? rows.map((row) => `
        <div class="result-row">
          <strong>${escapeHtml(row.label)}</strong>
          <span>${escapeHtml(row.detail)}</span>
          <span class="${row.ok ? 'result-ok' : 'result-fail'}">${row.ok ? 'ok' : 'fail'}</span>
        </div>
      `).join('') : '<p class="users-note">Recovery ejecutado sin resultados detallados.</p>'}
    </div>
  `;
}

function renderLogsViewer(project, entry = null) {
  const filters = entry?.filters ?? { service: '', tail: 220, q: '', level: 'all' };
  const payload = entry?.payload ?? {};
  const filtered = filteredLogLines(payload, filters);
  return `
    <div class="logs-viewer" data-log-viewer="${escapeHtml(project.id)}">
      <div class="logs-toolbar">
        <label>
          <span class="field-label">Servicio</span>
          <select data-log-control="service">
            <option value="" ${filters.service ? '' : 'selected'}>Todos</option>
            ${(project.services ?? []).map((service) => {
              const name = serviceName(service);
              return `<option value="${escapeHtml(name)}" ${filters.service === name ? 'selected' : ''}>${escapeHtml(name)}</option>`;
            }).join('')}
          </select>
        </label>
        <label>
          <span class="field-label">Tail</span>
          <input data-log-control="tail" type="number" min="20" max="1000" step="20" value="${escapeHtml(filters.tail ?? 220)}">
        </label>
        <label>
          <span class="field-label">Nivel</span>
          <select data-log-control="level" data-logs-filter>
            ${['all', 'error', 'warn', 'info'].map((level) => `<option value="${level}" ${filters.level === level ? 'selected' : ''}>${escapeHtml(level)}</option>`).join('')}
          </select>
        </label>
        <label>
          <span class="field-label">Buscar</span>
          <input data-log-control="q" data-logs-filter value="${escapeHtml(filters.q ?? '')}" placeholder="Texto en logs">
        </label>
        <button class="button secondary" data-action="refresh-logs" data-id="${escapeHtml(project.id)}" type="button">Actualizar</button>
      </div>
      <div class="log-summary">
        <span>${escapeHtml(filtered.visible.length)}/${escapeHtml(filtered.total)} lineas</span>
        ${payload.service ? `<span>${escapeHtml(payload.service)}</span>` : '<span>todos los servicios</span>'}
        ${filtered.hidden ? `<span>${escapeHtml(filtered.hidden)} ocultas por filtro</span>` : ''}
      </div>
      <pre class="log-output" data-log-output>${escapeHtml(filtered.visible.join('\n') || 'Sin logs para estos filtros.')}</pre>
    </div>
  `;
}

function readLogFiltersFromDetail(projectId) {
  const viewer = detailBody.querySelector(`[data-log-viewer="${projectId}"]`);
  const read = (name, fallback = '') => viewer?.querySelector(`[data-log-control="${name}"]`)?.value ?? fallback;
  return {
    service: read('service', ''),
    tail: Math.min(1000, Math.max(20, Number(read('tail', 220)) || 220)),
    level: read('level', 'all'),
    q: read('q', '').trim(),
  };
}

function filteredLogLines(payload, filters) {
  const lines = String(payload.stdout || payload.stderr || '')
    .split(/\r?\n/u)
    .filter(Boolean);
  const query = String(filters.q ?? '').toLowerCase();
  const level = filters.level ?? 'all';
  const visible = lines.filter((line) => {
    if (query && !line.toLowerCase().includes(query)) {
      return false;
    }
    return level === 'all' || logLineLevel(line) === level;
  });
  return {
    total: lines.length,
    visible,
    hidden: Math.max(0, lines.length - visible.length),
  };
}

function logLineLevel(line) {
  const text = String(line).toLowerCase();
  if (/(error|exception|fatal|failed|traceback)/u.test(text)) {
    return 'error';
  }
  if (/(warn|warning|deprecated|retry)/u.test(text)) {
    return 'warn';
  }
  return 'info';
}

function updateVisibleLogOutput(projectId) {
  const entry = state.projectLogs.get(projectId);
  const viewer = detailBody.querySelector(`[data-log-viewer="${projectId}"]`);
  const output = viewer?.querySelector('[data-log-output]');
  if (!entry || !viewer || !output) {
    return;
  }
  const filters = readLogFiltersFromDetail(projectId);
  entry.filters = filters;
  const filtered = filteredLogLines(entry.payload, filters);
  output.textContent = filtered.visible.join('\n') || 'Sin logs para estos filtros.';
}

function renderHostPortExposure(project) {
  if (!hasHostPortExposure(project)) {
    return '';
  }

  const ports = project.hostPortExposure.directHostPorts ?? [];
  const notice = hostPortExposureNeedsAttention(project)
    ? 'Hay puertos publicados directamente en el host. Revísalo si esperabas que este stack solo entrara por Traefik.'
    : 'Puede ser intencional en stacks legacy. Retíralo cuando ya no necesites el fallback localhost.';
  return `
    <div class="notice-list">
      <div class="notice">
        <strong>Puertos host activos</strong>
        <span>${escapeHtml(notice)}</span>
      </div>
      <div class="result-table">
        ${ports.map((port) => `
          <div class="result-row">
            <strong>${escapeHtml(port.service)}</strong>
            <span>${escapeHtml(port.host)}:${escapeHtml(port.publishedPort)} -> ${escapeHtml(port.targetPort)}/${escapeHtml(port.protocol ?? 'tcp')}</span>
            <span class="result-fail">host</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderLocalhostPortConflicts(project) {
  if (!hasLocalhostPortConflicts(project)) {
    return '';
  }

  const conflicts = project.localhostPortConflicts.conflicts ?? [];
  return `
    <div class="notice-list">
      <div class="notice">
        <strong>Localhost ocupado</strong>
        <span>Este stack funciona por Traefik, pero un cambio a localhost chocaría con contenedores no registrados en StackDesk.</span>
      </div>
      <div class="result-table">
        ${conflicts.map((conflict) => `
          <div class="result-row">
            <strong>${escapeHtml(conflict.role)}</strong>
            <span>:${escapeHtml(conflict.port)} lo publica ${escapeHtml(conflict.container ?? 'contenedor externo')} ${conflict.composeProject ? `(${escapeHtml(conflict.composeProject)})` : ''}</span>
            <span class="result-fail">busy</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderBackupHistory(project, history = null) {
  if (history?.loading) {
    return '<span class="project-meta">Cargando historial de backups...</span>';
  }

  if (history?.error) {
    return `<span class="notice">No se pudo cargar backup history: ${escapeHtml(history.error)}</span>`;
  }

  const backups = history?.data?.backups ?? [];
  if (!backups.length) {
    const count = project.backupSummary?.count ?? 0;
    return `<span class="project-meta">${count ? 'Historial pendiente de cargar.' : 'Sin backups registrados.'}</span>`;
  }

  return `
    <div class="backup-list">
      ${backups.map((backup) => `
        <div class="backup-item">
          <div class="backup-head">
            <div>
              <strong>${escapeHtml(backup.label)}</strong>
              <span>${escapeHtml(new Date(backup.createdAt).toLocaleString())}</span>
            </div>
            <button class="button ghost tiny" data-action="restore-backup" data-id="${escapeHtml(project.id)}" data-backup-id="${escapeHtml(backup.id)}" type="button" aria-label="${escapeHtml(`Restaurar backup ${backup.label} de ${project.name ?? project.id}`)}">Restaurar</button>
          </div>
          <div class="backup-files">
            ${(backup.files ?? []).slice(0, 5).map((file) => `<span>${escapeHtml(backupDisplayPath(file.source ?? file.name, 'archivo no mostrado'))} · ${escapeHtml(formatBytes(file.bytes))}</span>`).join('')}
            ${(backup.files?.length ?? 0) > 5 ? `<span>+${escapeHtml(backup.files.length - 5)} mas</span>` : ''}
          </div>
          <small>${escapeHtml(backup.fileCount)} archivos · ${escapeHtml(formatBytes(backup.totalBytes))} · ${escapeHtml(backupDisplayPath(backup.relativePath, 'ruta no mostrada'))}</small>
        </div>
      `).join('')}
      ${history.data.truncated ? `<span class="project-meta">+${escapeHtml(history.data.truncated)} backups mas</span>` : ''}
    </div>
  `;
}

function backupDisplayPath(value, fallback = 'ruta no mostrada') {
  const text = String(value ?? '').trim().replaceAll('\\', '/');
  if (!text || text.includes('\0') || text.startsWith('/') || /^[A-Za-z]:\//u.test(text) || text.split('/').includes('..') || containsSensitiveToken(text)) {
    return fallback;
  }
  return text;
}

function containsSensitiveToken(value) {
  return /(password|passwd|secret|token|credential|authorization|auth)/iu.test(String(value));
}

function formatBytes(value) {
  const bytes = Number(value ?? 0);
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

async function loadBackupHistory(projectId) {
  const current = state.backupHistory.get(projectId);
  if (current?.loading) {
    return;
  }

  state.backupHistory.set(projectId, {
    loading: true,
    data: current?.data ?? null,
    error: null,
  });
  renderBackupHistorySection(projectId);

  try {
    const data = await api(`/api/projects/${encodeURIComponent(projectId)}/backups?limit=8`);
    state.backupHistory.set(projectId, { loading: false, data, error: null });
  } catch (error) {
    state.backupHistory.set(projectId, { loading: false, data: null, error: error.message });
  }

  renderBackupHistorySection(projectId);
}

function renderBackupHistorySection(projectId) {
  if (!detailDialog.open) {
    return;
  }

  const target = document.querySelector('#backup-history');
  const project = projectById(projectId);
  if (!target || target.dataset?.projectId !== projectId || !project) {
    return;
  }

  target.innerHTML = renderBackupHistory(project, state.backupHistory.get(projectId));
}

function renderProjectActivity(project, activity = null) {
  if (activity?.loading) {
    return '<span class="project-meta">Cargando actividad...</span>';
  }

  if (activity?.error) {
    return `<span class="notice">No se pudo cargar actividad: ${escapeHtml(activity.error)}</span>`;
  }

  const events = activity?.data?.events ?? [];
  if (!events.length) {
    return '<span class="project-meta">Sin actividad registrada desde que StackDesk guarda auditoria.</span>';
  }

  return `
    <div class="activity-list">
      ${events.map((event) => `
        <div class="activity-item">
          <span class="activity-dot"></span>
          <div>
            <strong>${escapeHtml(event.label ?? event.type)}</strong>
            <span>${escapeHtml(activityEventSubtitle(event))}</span>
            ${event.result ? `<small>${escapeHtml(event.result)}</small>` : ''}
          </div>
        </div>
      `).join('')}
      ${activity.data.truncated ? `<span class="project-meta">+${escapeHtml(activity.data.truncated)} eventos mas</span>` : ''}
    </div>
  `;
}

function activityEventSubtitle(event) {
  const actor = event.actor?.username ? `${event.actor.username}${event.actor.role ? ` (${event.actor.role})` : ''}` : 'sistema';
  const duration = event.durationMs ? ` · ${event.durationMs}ms` : '';
  return `${new Date(event.at).toLocaleString()} · ${actor}${duration}`;
}

async function loadProjectActivity(projectId) {
  const current = state.projectActivity.get(projectId);
  if (current?.loading) {
    return;
  }

  state.projectActivity.set(projectId, {
    loading: true,
    data: current?.data ?? null,
    error: null,
  });
  renderProjectActivitySection(projectId);

  try {
    const data = await api(`/api/projects/${encodeURIComponent(projectId)}/activity?limit=30`);
    state.projectActivity.set(projectId, { loading: false, data, error: null });
  } catch (error) {
    state.projectActivity.set(projectId, { loading: false, data: null, error: error.message });
  }

  renderProjectActivitySection(projectId);
}

function renderProjectActivitySection(projectId) {
  if (!detailDialog.open) {
    return;
  }

  const target = document.querySelector('#project-activity');
  const project = projectById(projectId);
  if (!target || target.dataset?.projectId !== projectId || !project) {
    return;
  }

  target.innerHTML = renderProjectActivity(project, state.projectActivity.get(projectId));
}

function renderDoctorChecks(report) {
  return `
    <div class="result-table">
      ${(report?.checks ?? []).map((check) => `
        <div class="result-row">
          <strong>${escapeHtml(check.id)}</strong>
          <span>${escapeHtml(check.message)}${check.hint ? ` · ${escapeHtml(check.hint)}` : ''}</span>
          <span class="${check.ok ? 'result-ok' : 'result-fail'}">${escapeHtml(check.ok ? 'ok' : check.severity)}</span>
        </div>
      `).join('')}
    </div>
  `;
}

function showDoctorDetail() {
  const report = state.doctor;
  if (!report) {
    return;
  }

  detailKicker.textContent = 'Sistema';
  detailTitle.textContent = 'Diagnostico';
  detailSubtitle.textContent = `${report.summary.failedErrors} errores · ${report.summary.failedWarnings} warnings`;
  detailBody.innerHTML = `
    <section class="detail-section">
      <h3>Resumen</h3>
      <div class="detail-grid">
        ${field('Estado', doctorNeedsAttention(report) ? 'Revisar' : 'Listo')}
        ${field('Checks', report.summary.total)}
        ${field('Errores', report.summary.failedErrors)}
        ${field('Warnings', report.summary.failedWarnings)}
        ${field('Host probes', report.environment?.diagnostics?.hostProbes ? 'Activos' : 'Omitidos')}
        ${field('Host tool probes', report.environment?.diagnostics?.hostToolProbes ? 'Activos' : 'Omitidos')}
        ${field('Workspace', report.environment?.workspaceRoot)}
      </div>
    </section>
    <section class="detail-section">
      <h3>Next actions</h3>
      ${report.nextActions?.length ? renderDoctorNextActions(report.nextActions) : '<span class="project-meta">Sin acciones pendientes</span>'}
    </section>
    <section class="detail-section">
      <h3>Checks</h3>
      ${renderDoctorChecks(report)}
    </section>
  `;
  if (!detailDialog.open) {
    detailDialog.showModal();
  }
  applyLanguage(detailDialog);
}

function showEnvironmentDetail() {
  const system = state.system ?? {};
  const registry = system.registry ?? {};
  const portal = system.portal ?? {};
  const traefik = system.traefik ?? {};
  const tls = traefik.tls ?? {};
  const diagnostics = state.doctor?.environment?.diagnostics ?? {};
  const security = portal.security ?? {};
  const operations = portal.operations ?? {};
  const autoRecovery = operations.autoRecovery ?? {};
  const processInfo = portal.process ?? {};
  const recipes = system.recipes ?? [];

  detailKicker.textContent = 'Sistema';
  detailTitle.textContent = 'Entorno local';
  detailSubtitle.textContent = `${compactOptionalPath(state.summary?.root ?? registry.root)} · ${stateLabel(portal.state)}`;
  detailBody.innerHTML = `
    <section class="detail-section">
      <h3>Workspace</h3>
      <div class="environment-grid">
        ${field('Root', compactOptionalPath(state.summary?.root ?? registry.root))}
        ${field('Registry', `${registry.projectCount ?? state.projects.length} proyectos`)}
        ${field('Estado', stateLabel(state.summary?.state))}
        ${field('Servicios', `${state.summary?.services?.running ?? 0}/${state.summary?.services?.total ?? 0} activos`)}
      </div>
    </section>
    <section class="detail-section">
      <h3>Portal</h3>
      <div class="environment-grid">
        ${field('Nombre', portal.name ?? 'StackDesk')}
        ${field('Versión', portal.version ?? 'local')}
        ${field('Fallback', portal.urls?.fallback ?? 'http://127.0.0.1:7777')}
        ${field('Traefik URL', portal.urls?.traefik ?? 'No configurado')}
        ${field('Proceso', processInfo.pid ? `pid ${processInfo.pid} · ${processInfo.host}:${processInfo.port}` : 'No disponible')}
        ${field('Uptime', portal.uptimeSeconds !== undefined ? `${Math.round(Number(portal.uptimeSeconds))}s` : 'No disponible')}
      </div>
    </section>
    <section class="detail-section">
      <h3>Traefik</h3>
      <div class="environment-grid">
        ${field('Estado', stateLabel(traefik.state))}
        ${field('Proyecto Compose', traefik.composeProject ?? 'No configurado')}
        ${field('Compose file', compactOptionalPath(traefik.composeFile))}
        ${field('Dashboard', traefik.urls?.dashboard ?? 'No configurado')}
        ${field('Red web', traefik.network?.exists ? 'Disponible' : 'No detectada')}
        ${field('Servicios', `${traefik.serviceSummary?.running ?? 0}/${traefik.serviceSummary?.total ?? 0} activos`)}
      </div>
    </section>
    <section class="detail-section">
      <h3>HTTPS local</h3>
      <div class="environment-grid">
        ${field('Puerto', tls.websecurePort ? `:${tls.websecurePort}` : 'No configurado')}
        ${field('Certificado', tls.certConfigured ? 'Generado' : 'Pendiente')}
        ${field('CA local', tls.caBacked ? 'Disponible' : 'Pendiente')}
        ${field('Trust store', tls.trustStore?.store ?? 'No detectado')}
        ${field('Scope', tls.trustStore?.scope ?? 'Manual')}
        ${field('Comando', tls.trustCommand ?? './devctl tls trust')}
      </div>
      <div class="notice-list">
        <div class="notice">
          <strong>Candado limpio</strong>
          <span>HTTPS funciona sin confianza local, pero el navegador avisara hasta ejecutar el comando de trust desde el host.</span>
        </div>
      </div>
    </section>
    ${renderExternalDockerPortsDetail(system.docker?.externalPublishedPorts)}
    <section class="detail-section">
      <h3>Seguridad</h3>
      <div class="environment-grid">
        ${field('Token escritura', security.writeTokenRequired ? 'Requerido' : 'No requerido')}
        ${field('Origen token', security.writeTokenSource ?? 'No configurado')}
        ${field('Token file', compactSensitivePath(security.writeTokenFile))}
        ${field('Header', security.writeTokenHeader ?? 'X-StackDesk-Write-Token')}
        ${field('Usuarios locales', portal.auth?.hasUsers ? 'Configurados' : 'Sin crear')}
        ${field('Sesion', portal.auth?.session ? `${portal.auth.session.role}: ${portal.auth.session.username}` : 'Sin login')}
        ${field('Host probes', diagnosticProbeLabel(diagnostics.hostProbes))}
        ${field('Host tools', diagnosticProbeLabel(diagnostics.hostToolProbes))}
      </div>
      <div class="notice-list">
        <div class="notice">
          <strong>Token protegido</strong>
          <span>El valor del token no se muestra en la API ni en esta vista; las rutas externas se ocultan.</span>
        </div>
      </div>
    </section>
    <section class="detail-section">
      <h3>Operaciones</h3>
      <div class="environment-grid">
        ${field('Autorecuperacion', autoRecovery.enabled ? 'Activa' : 'Manual')}
        ${field('Intervalo', autoRecovery.enabled ? formatDurationMs(autoRecovery.intervalMs) : 'No configurado')}
        ${field('Configuracion', autoRecovery.source === 'settings' ? 'UI persistida' : autoRecovery.source === 'environment' ? 'Variables de entorno' : 'Por defecto')}
        ${field('Solo lectura', autoRecovery.readOnlyBlocked ? 'Bloqueada' : 'No bloqueada')}
        ${field('Ultimo ciclo', autoRecovery.lastFinishedAt ? new Date(autoRecovery.lastFinishedAt).toLocaleString() : 'Sin ejecutar')}
      </div>
      <div class="notice-list">
        <div class="notice">
          <strong>Recovery controlado</strong>
          <span>Por defecto StackDesk recomienda y espera accion manual. Puedes activar la autorecuperacion desde Recovery Center; las variables de entorno quedan como configuracion inicial para despliegues privados.</span>
        </div>
      </div>
    </section>
    ${renderPortalUsersSection(portal.auth)}
    <section class="detail-section">
      <h3>Recetas activas</h3>
      <div class="capability-list">
        ${recipes.map((recipe) => `<span class="capability-chip">${escapeHtml(recipe.name ?? recipe.id)}</span>`).join('') || '<span class="project-meta">Sin recetas cargadas</span>'}
      </div>
    </section>
  `;
  if (!detailDialog.open) {
    detailDialog.showModal();
  }
  applyLanguage(detailDialog);
}

function showAutoRecoveryConfig() {
  const autoRecovery = currentAutoRecoveryStatus();
  const readOnly = Boolean(state.system?.portal?.security?.readOnly);
  const disabled = readOnly ? 'disabled aria-disabled="true"' : '';
  const intervalSeconds = Math.round(Number(autoRecovery.intervalMs ?? 60_000) / 1000);
  const startDelaySeconds = Math.round(Number(autoRecovery.startDelayMs ?? 15_000) / 1000);
  const sourceLabel = autoRecovery.source === 'settings'
    ? 'Guardada desde UI'
    : autoRecovery.source === 'environment'
      ? 'Inicializada desde variables de entorno'
      : 'Valores por defecto';

  detailKicker.textContent = 'Sistema';
  detailTitle.textContent = 'Autorecuperacion';
  detailSubtitle.textContent = autoRecovery.enabled
    ? `Activa cada ${formatDurationMs(autoRecovery.intervalMs)}`
    : 'Modo manual por defecto';
  detailBody.innerHTML = `
    <section class="detail-section">
      <h3>Configuracion</h3>
      ${renderAutoRecoverySummary(autoRecovery)}
      <form class="portal-user-form settings-form" data-system-form="auto-recovery">
        <label class="checkbox-row">
          <input name="enabled" type="checkbox" ${autoRecovery.enabled ? 'checked' : ''} ${disabled}>
          <span>Activar autorecuperacion</span>
        </label>
        <label>
          <span>Intervalo (segundos)</span>
          <input name="intervalSeconds" type="number" min="10" max="3600" step="5" value="${escapeHtml(intervalSeconds)}" ${disabled}>
        </label>
        <label>
          <span>Primer chequeo (segundos)</span>
          <input name="startDelaySeconds" type="number" min="1" max="600" step="1" value="${escapeHtml(startDelaySeconds)}" ${disabled}>
        </label>
        <button class="button primary" type="submit" ${disabled}>Guardar</button>
      </form>
      <div class="environment-grid">
        ${field('Origen', sourceLabel)}
        ${field('Archivo', autoRecovery.settingsFile ?? 'No disponible')}
        ${field('Siguiente ciclo', autoRecovery.nextRunAt ? new Date(autoRecovery.nextRunAt).toLocaleString() : 'No programado')}
        ${field('Ultimo resultado', autoRecovery.lastResultSummary ? `${autoRecovery.lastResultSummary.executedCount ?? 0} acciones, ${autoRecovery.lastResultSummary.failedCount ?? 0} fallos` : 'Sin ejecutar')}
      </div>
      <div class="notice-list">
        <div class="notice">
          <strong>Sin borrados</strong>
          <span>La autorecuperacion usa el mismo plan seguro de Recovery Center: propone y ejecuta arranques con docker compose up -d, sin eliminar volumenes.</span>
        </div>
        ${readOnly ? `
          <div class="notice">
            <strong>Solo lectura</strong>
            <span>El portal esta en modo read-only, asi que esta configuracion no se puede modificar desde la UI.</span>
          </div>
        ` : ''}
      </div>
    </section>
  `;
  if (!detailDialog.open) {
    detailDialog.showModal();
  }
  applyLanguage(detailDialog);
}

function renderExternalDockerPortsDetail(runtime) {
  if (!runtime) {
    return '';
  }
  if (!runtime.ok) {
    return `
      <section class="detail-section">
        <h3>Puertos Docker externos</h3>
        <div class="empty-state">${escapeHtml(runtime.error ?? 'Docker no disponible')}</div>
      </section>
    `;
  }

  const ports = runtime.ports ?? [];
  return `
    <section class="detail-section">
      <h3>Puertos Docker externos</h3>
      ${ports.length ? `
        <div class="result-table">
          ${ports.map((port) => `
            <div class="result-row">
              <strong>${escapeHtml(hostPortLabel(port))}</strong>
              <span>${escapeHtml(`${containerLabel(port)} · ${targetPortLabel(port)}`)}</span>
              <span>${escapeHtml(port.image ?? 'imagen n/a')}</span>
            </div>
          `).join('')}
        </div>
        ${(runtime.count ?? ports.length) > ports.length ? `<span class="project-meta">+${escapeHtml((runtime.count ?? ports.length) - ports.length)} puertos truncados</span>` : ''}
      ` : '<span class="project-meta">No hay puertos externos publicados.</span>'}
    </section>
  `;
}

function renderPortalUsersSection(auth = {}) {
  const session = auth?.session;
  const isAdmin = session?.role === 'admin';
  const users = auth?.users ?? [];

  if (!auth?.hasUsers) {
    return `
      <section class="detail-section">
        <h3>Usuarios locales</h3>
        ${renderPortalRoleGrid(auth)}
        <div class="empty-state">Pulsa Entrar para crear el primer admin local.</div>
      </section>
    `;
  }

  return `
    <section class="detail-section">
      <h3>Usuarios locales</h3>
      <div class="portal-user-panel">
        ${renderPortalRoleGrid(auth)}
        <div class="portal-user-list">
          ${users.length ? users.map(renderPortalUser).join('') : '<span class="project-meta">Entra como admin para ver y crear usuarios locales.</span>'}
        </div>
        ${isAdmin ? `
          <form class="portal-user-form" data-system-form="create-portal-user">
            <label>
              <span>Usuario</span>
              <input name="username" autocomplete="off" placeholder="ops">
            </label>
            <label>
              <span>Rol</span>
              <select name="role">
                <option value="operator">operator</option>
                <option value="viewer">viewer</option>
                <option value="admin">admin</option>
              </select>
            </label>
            <label>
              <span>Password</span>
              <input name="password" type="password" autocomplete="new-password" placeholder="min. 8 caracteres">
            </label>
            <button class="button primary" type="submit">Crear usuario</button>
          </form>
        ` : ''}
      </div>
    </section>
  `;
}

function renderPortalUser(user) {
  return `
    <div class="portal-user-row">
      <strong>${escapeHtml(user.username)}</strong>
      <span>${escapeHtml(user.role)}</span>
    </div>
  `;
}

function renderPortalRoleGrid(auth = {}) {
  const roles = auth.roles ?? ['admin', 'operator', 'viewer'];
  return `
    <div class="role-grid">
      ${roles.map((role) => `
        <div class="role-card">
          <strong>${escapeHtml(role)}</strong>
          <span>${escapeHtml(roleDescription(role))}</span>
        </div>
      `).join('')}
    </div>
  `;
}

function roleDescription(role) {
  return {
    admin: 'Configura proyectos, gestiona usuarios y revela credenciales demo declaradas.',
    operator: 'Arranca, para, reinicia y opera infraestructura sin cambiar configuracion.',
    viewer: 'Supervisa estado, URLs, logs y usuarios demo sin ejecutar acciones.',
  }[role] ?? 'Rol local';
}

function renderDoctorNextActions(actions) {
  return `
    <div class="attention-list">
      ${actions.map((item) => `
        <div class="attention-item" data-tone="${escapeHtml(item.severity === 'error' ? 'misconfigured' : 'partial')}">
          <strong>${escapeHtml(item.id)}</strong>
          <span>${escapeHtml(item.hint ?? item.message)}</span>
        </div>
      `).join('')}
    </div>
  `;
}

function renderScan(result, preview = null, analysis = state.lastAiAnalysis) {
  state.lastScan = result;
  state.lastPreview = preview;
  state.lastAiAnalysis = analysis;
  const existing = state.projects.find((project) => project.id === result.id || project.path === result.path);
  scanResult.classList.remove('is-hidden');
  scanResult.textContent = JSON.stringify(analysis ?? preview ?? result, null, 2);
  scanResult.classList.add('is-hidden');
  const scanSummary = renderScanOverview(result, preview, existing);
  const assistantPanel = analysis ? renderAiAnalysis(analysis) : '';
  const aiButton = '<button class="button secondary" data-scan-action="ai-analyze" type="button">Analizar con IA</button>';

  if (result.needsReview) {
    scanActions.innerHTML = `
      ${scanSummary}
      ${assistantPanel}
      ${renderScanWarnings(result)}
      <div class="scan-action-bar">
        ${aiButton}
        <button class="button secondary" data-scan-action="toggle-json" type="button">Ver JSON</button>
        ${scanClearButton()}
      </div>
    `;
    applyLanguage(scanActions);
    return;
  }

  if (existing) {
    scanActions.innerHTML = `
      ${scanSummary}
      ${assistantPanel}
      <div class="notice">Ya registrado como ${escapeHtml(existing.id)}.</div>
      <div class="scan-action-bar">
        ${aiButton}
        <button class="button secondary" data-action="detail" data-id="${escapeHtml(existing.id)}" type="button">Ver detalle</button>
        <button class="button secondary" data-scan-action="toggle-json" type="button">Ver JSON</button>
        ${scanClearButton()}
      </div>
    `;
    applyLanguage(scanActions);
    return;
  }

  scanActions.innerHTML = `
    ${scanSummary}
    ${assistantPanel}
    ${renderScanWarnings(result)}
    ${renderOnboardingWizard(result, preview, aiButton)}
  `;
  applyLanguage(scanActions);
}

function scanClearButton() {
  return '<button class="button ghost" data-scan-action="clear" type="button">Limpiar</button>';
}

function renderOnboardingWizard(result, preview, aiButton) {
  const planPreview = preview ? renderPlanPreview(preview) : `
    <section class="plan-panel" data-risk="none">
      <div class="plan-head">
        <strong>Preview pendiente</strong>
        <span>El plan se calculara antes de aplicar cambios.</span>
      </div>
    </section>
  `;

  const blocked = preview?.ready === false;
  const blockedAttributes = blocked
    ? 'disabled aria-disabled="true" title="La configuracion cambiaria como funciona el proyecto. Revisa el motivo antes de aplicar."'
    : '';

  return `
    <section class="onboarding-wizard" aria-label="Alta guiada de proyecto">
      <div class="wizard-steps" aria-label="Progreso de alta">
        ${wizardStep('1', 'Carpeta', 'done')}
        ${wizardStep('2', 'Scan', 'done')}
        ${wizardStep('3', 'Preview', preview ? 'done' : 'active')}
        ${wizardStep('4', 'Aplicar', 'pending')}
      </div>
      ${planPreview}
      <div class="wizard-choice-grid">
        <article class="wizard-choice primary">
          <span class="eyebrow">Recomendado</span>
          <strong>Traefik HTTP</strong>
          <p>Registra, prepara labels y arranca el stack con URL .test local.</p>
          <button class="button primary" data-scan-action="prepare-start" type="button" ${blockedAttributes}>Preparar y arrancar en Traefik</button>
        </article>
        <article class="wizard-choice">
          <span class="eyebrow">TLS local</span>
          <strong>Traefik HTTPS</strong>
          <p>Usa HTTPS cuando el proxy local y certificados ya estan listos.</p>
          <button class="button secondary" data-scan-action="prepare-start-https" type="button" ${blockedAttributes}>Traefik HTTPS</button>
        </article>
        <article class="wizard-choice">
          <span class="eyebrow">Inventario</span>
          <strong>Solo registrar</strong>
          <p>Anade el proyecto al registro sin tocar archivos ni arrancar contenedores.</p>
          <button class="button secondary" data-scan-action="register" type="button">Registrar sin preparar</button>
        </article>
      </div>
      <div class="scan-action-bar">
        ${aiButton}
        <button class="button ghost" data-scan-action="toggle-json" type="button">Ver JSON</button>
        ${scanClearButton()}
      </div>
    </section>
  `;
}

function wizardStep(index, label, stateName) {
  return `
    <div class="wizard-step" data-state="${escapeHtml(stateName)}">
      <span>${escapeHtml(index)}</span>
      <strong>${escapeHtml(label)}</strong>
    </div>
  `;
}

function renderScanOverview(result, preview, existing) {
  const recipe = recipeDefinition(result.recipe);
  const confidence = confidenceTone(result.confidence);
  const project = preview?.project ?? null;
  const primary = project?.urls?.traefik ?? `http://${result.id}.test`;
  const localhost = project?.urls?.localhost ?? (result.detectedPorts?.app?.host ? `http://localhost:${result.detectedPorts.app.host}` : null);
  const needsReview = result.needsReview || preview?.ready === false;
  const status = existing ? 'Registrado' : (needsReview ? 'Requiere revision' : 'Listo para preparar');

  return `
    <section class="scan-shell" data-confidence="${escapeHtml(confidence)}">
      <div class="scan-hero">
        <div class="scan-identity">
          <span class="eyebrow">Preview de alta</span>
          <h3>${escapeHtml(result.name ?? result.id)}</h3>
          <p>${escapeHtml(compactPath(result.path))}</p>
        </div>
        <div class="confidence-widget">
          <span class="status-badge ${escapeHtml(needsReview ? 'partial' : 'running')}">${escapeHtml(status)}</span>
          <strong>${escapeHtml(percent(result.confidence))}</strong>
          <span>confianza</span>
          <div class="confidence-meter" aria-hidden="true"><span style="width: ${escapeHtml(percent(result.confidence))}"></span></div>
        </div>
      </div>

      <div class="scan-grid">
        ${scanFact('Receta', result.recipe ?? result.type, recipe?.name ?? 'Detectada automaticamente')}
        ${scanFact('Servicio app', result.appService ?? 'Sin detectar', result.composeServices?.length ? `${result.composeServices.length} servicios Compose` : 'Sin servicios')}
        ${scanFact('Compose', result.composeFile ?? 'Sin compose', result.hasTraefikOverride ? 'Traefik ya detectado' : 'StackDesk generara labels')}
        ${scanFact('URLs', primary.replace(/^https?:\/\//, ''), localhost ? `Fallback ${localhost.replace(/^https?:\/\//, '')}` : 'Sin fallback local')}
      </div>

      ${recipe?.description ? `<p class="recipe-copy">${escapeHtml(recipe.description)}</p>` : ''}
      ${renderDetectedPorts(result)}
      ${renderPortConflicts(preview ?? result)}
      ${renderCapabilityChips(result.capabilities)}
    </section>
  `;
}

function scanFact(label, value, note) {
  return `
    <div class="scan-fact">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `;
}

function renderAiAnalysis(analysis) {
  const risks = analysis.risks ?? [];
  const recommendations = analysis.recommendations ?? [];
  const scripts = analysis.scripts ?? [];
  const questions = analysis.questions ?? [];
  const manifest = analysis.manifestSuggestion;
  const highRiskCount = risks.filter((risk) => ['danger', 'misconfigured'].includes(risk.severity)).length;
  const confidence = analysis.confidence ?? 0;
  const providerLabel = analysis.provider === 'openai'
    ? `OpenAI${analysis.model ? ` · ${analysis.model}` : ''}`
    : 'Asistente local';
  const remoteStatus = analysis.remote?.ok === false
    ? `<span class="status-badge partial">Fallback local</span>`
    : '';

  return `
    <section class="ai-panel" aria-label="Analisis inteligente">
      <div class="ai-head">
        <div>
          <span class="eyebrow">${escapeHtml(providerLabel)}</span>
          <h3>Analisis de onboarding</h3>
          <p>${escapeHtml(analysis.summary ?? 'Analisis generado localmente.')}</p>
        </div>
        <div class="ai-score">
          <strong>${escapeHtml(confidence)}%</strong>
          <span>confianza</span>
          ${remoteStatus}
        </div>
      </div>
      <div class="ai-privacy">
        ${escapeHtml(analysis.privacy?.note ?? 'Analisis local: no se envian archivos a proveedores externos.')}
      </div>
      <div class="ai-grid">
        <div class="ai-block">
          <div class="ai-block-head">
            <strong>Riesgos</strong>
            <span class="status-badge ${escapeHtml(highRiskCount ? 'misconfigured' : (risks.length ? 'partial' : 'running'))}">${escapeHtml(risks.length)}</span>
          </div>
          ${risks.length ? risks.slice(0, 6).map(renderAiRisk).join('') : '<p>Sin riesgos relevantes detectados.</p>'}
        </div>
        <div class="ai-block">
          <div class="ai-block-head">
            <strong>Recomendaciones</strong>
            <span class="status-badge running">${escapeHtml(recommendations.length)}</span>
          </div>
          ${recommendations.slice(0, 5).map(renderAiRecommendation).join('')}
        </div>
      </div>
      <div class="ai-grid compact">
        <div class="ai-block">
          <div class="ai-block-head">
            <strong>Scripts revisados</strong>
            <span class="status-badge ${escapeHtml(scripts.some((script) => script.risk === 'danger') ? 'misconfigured' : 'running')}">${escapeHtml(scripts.length)}</span>
          </div>
          ${scripts.length ? scripts.slice(0, 5).map(renderAiScript).join('') : '<p>No se detectaron scripts de setup o arranque.</p>'}
        </div>
        <div class="ai-block">
          <div class="ai-block-head">
            <strong>Manifest sugerido</strong>
            <span class="status-badge ${escapeHtml(manifest ? 'running' : 'partial')}">${escapeHtml(manifest ? 'Listo' : 'Pendiente')}</span>
          </div>
          ${manifest ? `
            <div class="ai-manifest">
              <span>${escapeHtml(manifest.id)} · ${escapeHtml(manifest.recipe ?? manifest.type)}</span>
              <strong>${escapeHtml(manifest.appService)} -> ${escapeHtml(manifest.urls?.traefik ?? 'sin URL')}</strong>
              <small>${escapeHtml(manifest.modeStrategy ?? 'compose')}</small>
            </div>
          ` : '<p>Faltan senales para generar un manifest fiable.</p>'}
          ${questions.length ? `<div class="ai-questions">${questions.slice(0, 4).map((question) => `<span>${escapeHtml(question)}</span>`).join('')}</div>` : ''}
        </div>
      </div>
    </section>
  `;
}

function renderAiRisk(risk) {
  return `
    <div class="ai-item" data-tone="${escapeHtml(aiTone(risk.severity))}">
      <strong>${escapeHtml(risk.title)}</strong>
      <span>${escapeHtml(risk.detail)}</span>
      ${risk.evidence ? `<code>${escapeHtml(risk.evidence)}</code>` : ''}
    </div>
  `;
}

function renderAiRecommendation(item) {
  return `
    <div class="ai-item" data-tone="${escapeHtml(aiTone(item.tone))}">
      <strong>${escapeHtml(item.title)}</strong>
      <span>${escapeHtml(item.detail)}</span>
    </div>
  `;
}

function renderAiScript(script) {
  return `
    <div class="ai-script" data-risk="${escapeHtml(script.risk)}">
      <span>${escapeHtml(script.file)} · ${escapeHtml(script.name)}</span>
      <strong>${escapeHtml(script.risk)}</strong>
      <code>${escapeHtml(script.command)}</code>
    </div>
  `;
}

function aiTone(value) {
  return {
    danger: 'misconfigured',
    review: 'partial',
    info: 'stopped',
    running: 'running',
    partial: 'partial',
    misconfigured: 'misconfigured',
  }[value] ?? 'stopped';
}

function renderDetectedPorts(result) {
  const ports = Object.entries(result.detectedPorts ?? {});
  if (!ports.length) {
    return `
      <div class="port-panel">
        <span class="port-label">Puertos</span>
        <p>No se han detectado puertos explicitos; se usaran los defaults seguros de la receta.</p>
      </div>
    `;
  }

  return `
    <div class="port-panel">
      <span class="port-label">Puertos detectados</span>
      <div class="port-grid">
        ${ports.map(([name, value]) => renderPortItem(name, value)).join('')}
      </div>
    </div>
  `;
}

function renderPortItem(name, value) {
  const details = [];
  if (value.host) {
    details.push(`host ${value.host}`);
  }
  if (value.container) {
    details.push(`container ${value.container}`);
  }
  if (value.smtp) {
    details.push(`smtp ${value.smtp}`);
  }
  if (value.dashboard) {
    details.push(`dashboard ${value.dashboard}`);
  }

  return `
    <div class="port-item">
      <strong>${escapeHtml(name)}</strong>
      <span>${escapeHtml(details.join(' -> ') || 'detectado')}</span>
      <small>${escapeHtml(value.source ?? 'compose')}</small>
    </div>
  `;
}

function renderPortConflicts(source) {
  const conflicts = source?.portConflicts ?? [];
  if (!conflicts.length) {
    return '';
  }

  const suggestions = source?.suggestedLocalhostPorts ?? {};

  return `
    <div class="port-panel" data-tone="warning">
      <span class="port-label">Conflictos localhost</span>
      <div class="port-grid">
        ${conflicts.map((conflict) => `
          <div class="port-item">
            <strong>${escapeHtml(`:${conflict.port}`)}</strong>
            <span>${escapeHtml(`${conflict.role} coincide con ${portConflictOwner(conflict)}`)}</span>
            <small>${suggestions[conflict.role] ? `Sugerido ${escapeHtml(suggestions[conflict.role])}` : escapeHtml(portConflictSource(conflict))}</small>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function portConflictOwner(conflict) {
  if (conflict.projectId) {
    return `proyecto ${conflict.projectId}`;
  }
  if (conflict.composeProject || conflict.service) {
    return `${conflict.composeProject ?? 'compose externo'}/${conflict.service ?? 'servicio'}`;
  }
  if (conflict.container) {
    return conflict.container;
  }
  return 'otro contenedor';
}

function portConflictSource(conflict) {
  if (conflict.conflictingRole) {
    return conflict.conflictingRole;
  }
  if (conflict.container) {
    return conflict.container;
  }
  return 'registrado';
}

function renderCapabilityChips(capabilities = []) {
  if (!capabilities.length) {
    return '';
  }

  return `
    <div class="capability-list" aria-label="Capacidades detectadas">
      ${capabilities.map((capability) => `<span class="capability-chip">${escapeHtml(capabilityLabel(capability))}</span>`).join('')}
    </div>
  `;
}

function renderScanWarnings(result) {
  const warnings = result.warnings ?? [];
  if (!warnings.length) {
    return '';
  }

  return `
    <div class="warning-list">
      ${warnings.map((warning) => `<span class="notice">${escapeHtml(warning)}</span>`).join('')}
    </div>
  `;
}

function renderPlanPreview(preview, options = {}) {
  if (!preview.ready) {
    return `
      <section class="plan-panel" data-risk="none">
        <div class="plan-head">
          <strong>${escapeHtml(options.title ?? 'Preview no disponible')}</strong>
          <span>${escapeHtml(preview.reason ?? 'Requiere revision.')}</span>
        </div>
      </section>
    `;
  }

  const writes = preview.plans.flatMap((plan) => plan.writes.map((write) => ({
    command: plan.command,
    ...write,
  })));
  const commands = preview.plans.flatMap((plan) => plan.commands);
  const diffs = writes.filter((write) => write.diff?.available && write.diff.lines?.length).slice(0, 2);

  return `
    <section class="plan-panel" data-risk="${escapeHtml(preview.summary.risk)}">
      <div class="plan-head">
        <strong>${escapeHtml(options.title ?? 'Plan de onboarding')}</strong>
        <span class="status-badge ${escapeHtml(riskTone(preview.summary.risk))}">Riesgo ${escapeHtml(preview.summary.risk)}</span>
      </div>

      <div class="plan-metrics">
        ${planMetric('Escrituras', preview.summary.writeCount, 'archivos/registry')}
        ${planMetric('Comandos', preview.summary.commandCount, commands.length ? 'stop/up previstos' : 'sin ejecucion')}
        ${planMetric('Rollback', preview.summary.rollbackReady ? 'Listo' : 'Revisar', 'snapshots antes de escribir')}
        ${preview.summary.localhostPortConflicts ? planMetric('Puertos', preview.summary.localhostPortConflicts, 'conflictos localhost') : ''}
      </div>

      <div class="plan-timeline">
        ${preview.plans.map((plan) => `
          <div class="plan-step" data-risk="${escapeHtml(plan.risk)}">
            <strong>${escapeHtml(plan.command)}</strong>
            <span>${escapeHtml(plan.summary.writeCount)} writes · ${escapeHtml(plan.summary.commandCount)} comandos</span>
          </div>
        `).join('')}
      </div>

      <div class="write-grid">
        ${writes.slice(0, 6).map(renderWriteRow).join('')}
        ${writes.length > 6 ? `<span class="project-meta">+${escapeHtml(writes.length - 6)} cambios mas</span>` : ''}
      </div>

      ${commands.length ? `<pre class="plan-command">${escapeHtml(commands.map((command) => command.join(' ')).join('\n'))}</pre>` : ''}
      ${renderDiffPreview(diffs)}
      <span class="project-meta">Los diffs de .env se muestran con secretos redacted.</span>
    </section>
  `;
}

function renderSwitchPreview(project, mode, plan, startPlan = null, options = {}) {
  const preview = operationPreviewFromPlan(plan);
  const startPreview = startPlan ? operationPreviewFromPlan(startPlan) : null;
  const dryRunCommand = devctlSwitchCommand(project.id, mode, { dryRun: true, start: false, https: options.https });
  const applyCommand = devctlSwitchCommand(project.id, mode, { start: false, https: options.https });
  const dryRunStartCommand = devctlSwitchCommand(project.id, mode, { dryRun: true, start: true, https: options.https });
  const applyStartCommand = devctlSwitchCommand(project.id, mode, { start: true, https: options.https });
  const sameMode = project.activeMode === mode;
  const configBlocked = (plan.configIssues?.length ?? 0) > 0;
  const configBlockedAttributes = configBlocked
    ? 'disabled aria-disabled="true" title="La configuracion cambiaria como funciona el proyecto. Revisa el motivo antes de aplicar."'
    : '';
  const startBlocked = !configBlocked && (startPlan?.portConflicts?.length ?? startPlan?.summary?.localhostPortConflicts ?? 0) > 0;
  const tlsDataset = options.https === true
    ? 'data-https="true"'
    : (options.https === false ? 'data-http="true"' : '');

  return `
    <div class="switch-preview">
      <div class="switch-preview-copy">
        <span class="eyebrow">Modo seguro</span>
        <p>${escapeHtml(sameMode
          ? `Revisa archivos, backups y comandos antes de reaplicar ${mode}. Util para reparar un override o confirmar que Traefik/localhost esta alineado.`
          : `Revisa archivos, backups y comandos antes de cambiar de ${project.activeMode} a ${mode}.`)}</p>
      </div>
      <div class="switch-command-grid">
        ${switchCommandCard('Preview CLI', dryRunCommand)}
        ${switchCommandCard('Aplicar CLI', applyCommand)}
        ${switchCommandCard('Preview + arranque', dryRunStartCommand)}
        ${switchCommandCard('Aplicar + arranque', applyStartCommand)}
      </div>
      ${renderPortConflicts(plan)}
      ${renderPlanPreview(preview, { title: 'Plan solo archivos' })}
      ${startPreview ? renderPlanPreview(startPreview, { title: 'Plan con arranque/recreacion' }) : ''}
      <div class="switch-preview-actions">
        <button class="button secondary" data-action="apply-switch" data-id="${escapeHtml(project.id)}" data-mode="${escapeHtml(mode)}" data-start="false" ${tlsDataset} data-preview-digest="${escapeHtml(plan.planDigest)}" type="button" ${configBlockedAttributes}>${escapeHtml(sameMode ? 'Reaplicar solo archivos' : 'Aplicar solo archivos')}</button>
        ${startPlan ? `<button class="button primary" data-action="apply-switch" data-id="${escapeHtml(project.id)}" data-mode="${escapeHtml(mode)}" data-start="true" ${tlsDataset} data-preview-digest="${escapeHtml(startPlan.planDigest)}" type="button" ${startBlocked ? 'disabled aria-disabled="true" title="Resuelve los conflictos localhost antes de aplicar y arrancar."' : configBlockedAttributes}>${escapeHtml(sameMode ? 'Reaplicar y arrancar' : 'Aplicar y arrancar')}</button>` : ''}
        <button class="button ghost" data-action="detail" data-id="${escapeHtml(project.id)}" type="button">Cancelar</button>
      </div>
      ${startBlocked ? '<span class="project-meta">Arranque bloqueado por conflictos localhost. Puedes aplicar solo archivos o ajustar puertos antes de arrancar.</span>' : ''}
    </div>
  `;
}

function renderRemovePreview(project, plan) {
  const preview = operationPreviewFromPlan(plan);
  return `
    <div class="switch-preview">
      <div class="switch-preview-copy">
        <span class="eyebrow">Accion reversible por YAML</span>
        <p>Esta accion elimina ${escapeHtml(project.name ?? project.id)} del registro central. Si sus contenedores siguen levantados, StackDesk los mostrara como Docker externo hasta que los pares o los vuelvas a registrar.</p>
      </div>
      ${renderPlanPreview(preview, { title: 'Plan de desregistro' })}
      <div class="switch-preview-actions">
        <button class="button danger" data-action="apply-remove" data-id="${escapeHtml(project.id)}" data-preview-digest="${escapeHtml(plan.planDigest)}" type="button">Desregistrar proyecto</button>
        <button class="button ghost" data-action="detail" data-id="${escapeHtml(project.id)}" type="button">Cancelar</button>
      </div>
    </div>
  `;
}

function operationPreviewFromPlan(plan) {
  const issues = plan.configIssues ?? [];
  return {
    ready: issues.length === 0,
    reason: issues.join(' ') || null,
    summary: {
      ...plan.summary,
      risk: plan.risk,
    },
    plans: [plan],
  };
}

function devctlSwitchCommand(projectId, mode, options = {}) {
  return [
    './devctl',
    'switch',
    shellToken(projectId),
    '--mode',
    shellToken(mode),
    options.https === true ? '--https' : null,
    options.https === false ? '--http' : null,
    options.dryRun ? '--dry-run' : null,
    options.start ? '--start' : null,
  ].filter(Boolean).join(' ');
}

function shellToken(value) {
  const text = String(value ?? '');
  return /^[A-Za-z0-9_.:-]+$/u.test(text)
    ? text
    : `'${text.replaceAll("'", "'\\''")}'`;
}

function switchCommandCard(label, command) {
  return `
    <div class="switch-command-card">
      <span>${escapeHtml(label)}</span>
      <code>${escapeHtml(command)}</code>
    </div>
  `;
}

function planMetric(label, value, note) {
  return `
    <div class="plan-metric">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value)}</strong>
      <small>${escapeHtml(note)}</small>
    </div>
  `;
}

function renderWriteRow(write) {
  const effect = write.effect ?? (write.before?.exists ? 'update' : 'create');
  return `
    <div class="write-row">
      <span>${escapeHtml(write.command)}</span>
      <strong>${escapeHtml(write.relativePath ?? write.path)}</strong>
      <small>${escapeHtml(write.action)} · ${escapeHtml(effect)} · rollback ${escapeHtml(write.rollback?.strategy ?? 'n/a')}</small>
    </div>
  `;
}

function renderDiffPreview(diffs) {
  if (!diffs.length) {
    return '';
  }

  return `
    <div class="diff-list">
      ${diffs.map((write) => `
        <div class="diff-block">
          <strong>${escapeHtml(write.relativePath ?? write.path)}</strong>
          <pre>${escapeHtml(write.diff.lines.slice(0, 8).join('\n'))}</pre>
        </div>
      `).join('')}
    </div>
  `;
}

async function openFolderBrowser(pathValue = '') {
  if (!folderDialog.open) {
    folderDialog.showModal();
  }
  await loadFolderBrowser(pathValue || scanPathInput.value.trim());
}

async function loadFolderBrowser(pathValue = '') {
  folderBody.innerHTML = '<div class="empty-state">Leyendo carpetas...</div>';
  applyLanguage(folderDialog);
  try {
    const query = folderDialog.querySelector('[data-folder-search]')?.value ?? '';
    const payload = await api(`/api/fs/directories?path=${encodeURIComponent(pathValue)}&q=${encodeURIComponent(query)}&hideInternal=1`);
    state.folderBrowser = payload;
    folderSubtitle.textContent = `${payload.relativePath} · ${payload.entries.length} carpetas`;
    folderBody.innerHTML = renderFolderBrowser(payload);
    applyLanguage(folderDialog);
  } catch (error) {
    folderBody.innerHTML = `<div class="empty-state">${escapeHtml(error.message)}</div>`;
    applyLanguage(folderDialog);
  }
}

function renderFolderBrowser(payload) {
  return `
    <section class="folder-browser">
      <div class="folder-current">
        <div>
          <span class="field-label">Carpeta actual</span>
          <strong>${escapeHtml(payload.relativePath)}</strong>
        </div>
        <div class="folder-actions">
          ${payload.parent ? `<button class="button secondary" data-folder-action="open" data-path="${escapeHtml(payload.parent)}" type="button">Subir</button>` : ''}
          <button class="button primary" data-folder-action="choose" data-path="${escapeHtml(payload.path)}" type="button">Usar esta carpeta</button>
        </div>
      </div>
      <input class="folder-search" data-folder-search value="${escapeHtml(payload.query ?? '')}" placeholder="Buscar carpeta" aria-label="Buscar carpeta">
      <div class="folder-list">
        ${payload.entries.map((entry) => `
          <button class="folder-row" data-candidate="${entry.projectCandidate ? 'true' : 'false'}" data-registered="${entry.registered ? 'true' : 'false'}" data-folder-action="open" data-path="${escapeHtml(entry.path)}" type="button">
            <span>
              <strong>${escapeHtml(entry.name)}</strong>
              <small>${escapeHtml(entry.relativePath)}</small>
            </span>
            <span class="folder-tags">
              ${entry.registered ? `<b>registrado: ${escapeHtml(entry.registeredProjectId)}</b>` : ''}
              ${entry.hasCompose ? '<b>compose</b>' : ''}
              ${entry.hasEnv ? '<b>.env</b>' : ''}
            </span>
          </button>
        `).join('') || '<div class="empty-state">Sin subcarpetas.</div>'}
      </div>
    </section>
  `;
}

function showGlossary() {
  detailKicker.textContent = 'Referencia';
  detailTitle.textContent = 'Glosario';
  detailSubtitle.textContent = 'Estados, avisos y etiquetas del portal.';
  detailBody.innerHTML = `
    <section class="detail-section">
      <h3>Estados</h3>
      <div class="glossary-grid">
        ${glossaryItem('Activo', 'Todos los servicios esperados estan activos.')}
        ${glossaryItem('Parado', 'No hay contenedores activos para ese proyecto.')}
        ${glossaryItem('Parcial', 'Hay servicios levantados, pero no todos o con avisos.')}
        ${glossaryItem('Error', 'StackDesk no puede leer o validar correctamente el proyecto.')}
      </div>
    </section>
    <section class="detail-section">
      <h3>Modos</h3>
      <div class="glossary-grid">
        ${glossaryItem('traefik', 'El proyecto se abre con dominio .test y no deberia publicar app ports directos.')}
        ${glossaryItem('localhost', 'El proyecto publica puertos directos en tu maquina. Util como fallback.')}
        ${glossaryItem('compose-file-chain', 'StackDesk arranca Compose usando el archivo base y el modo elegido.')}
        ${glossaryItem('legacy-override', 'StackDesk mantiene docker-compose.override.yml para respetar proyectos existentes.')}
      </div>
    </section>
    <section class="detail-section">
      <h3>Avisos</h3>
      <div class="glossary-grid">
        ${glossaryItem('Puertos Docker externos', 'Puertos publicados por contenedores que no estan registrados como proyectos StackDesk.')}
        ${glossaryItem('Localhost ocupado', 'Cambiar ese proyecto a localhost chocaria con puertos ya publicados.')}
        ${glossaryItem('Puertos host activos', 'Un proyecto en modo Traefik sigue publicando puertos directos. Puede ser intencional o legacy.')}
        ${glossaryItem('Sin verificacion HTTP', 'El proyecto esta arriba, pero aun no has pulsado Verificar para guardar evidencia.')}
      </div>
    </section>
  `;
  if (!detailDialog.open) {
    detailDialog.showModal();
  }
  applyLanguage(detailDialog);
}

function glossaryItem(title, body) {
  return `
    <div class="glossary-item">
      <strong>${escapeHtml(title)}</strong>
      <span>${escapeHtml(body)}</span>
    </div>
  `;
}

projectsEl.addEventListener('click', async (event) => {
  const emptyButton = event.target.closest('button[data-empty-action]');
  if (emptyButton) {
    await handleEmptyAction(emptyButton.dataset.emptyAction);
    return;
  }

  const button = event.target.closest('button[data-action]');
  if (!button) {
    return;
  }

  button.disabled = true;
  try {
    await handleProjectAction(button.dataset.action, button.dataset.id, button);
  } catch (error) {
    showToast('Accion fallida', error.message, 'error');
  } finally {
    button.disabled = false;
    button.classList.remove('is-loading');
  }
});

mainEl.addEventListener('click', async (event) => {
  const viewButton = event.target.closest('[data-view-target]');
  if (viewButton) {
    setView(viewButton.dataset.viewTarget);
    return;
  }

  const systemButton = event.target.closest('button[data-system-action]');
  if (systemButton && !systemButton.closest('#system-panel')) {
    await handleSystemAction(systemButton.dataset.systemAction, systemButton);
    return;
  }

  const projectButton = event.target.closest('button[data-action]');
  if (!projectButton || projectButton.closest('#projects, #detail-body, #scan-actions')) {
    return;
  }

  projectButton.disabled = true;
  try {
    await handleProjectAction(projectButton.dataset.action, projectButton.dataset.id, projectButton);
  } catch (error) {
    showToast('Accion fallida', error.message, 'error');
  } finally {
    projectButton.disabled = false;
    projectButton.classList.remove('is-loading');
  }
});

for (const button of navButtons) {
  button.addEventListener('click', () => setView(button.dataset.viewTarget));
}

projectFilterPanel?.addEventListener('toggle', () => {
  const isCompact = window.matchMedia ? window.matchMedia('(max-width: 760px)').matches : false;
  if (isCompact) {
    state.projectFilterPanelTouched = projectFilterPanel.open;
  }
});

window.addEventListener?.('resize', () => updateProjectFilterPanel());

async function handleEmptyAction(action) {
  if (action === 'focus-scan') {
    setView('add');
    $('#scan-path').focus();
    scanForm.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  if (action === 'refresh') {
    await refresh({ silent: true });
  }
}

detailBody.addEventListener('click', async (event) => {
  const systemButton = event.target.closest('button[data-system-action]');
  if (systemButton) {
    try {
      await handleSystemAction(systemButton.dataset.systemAction, systemButton);
    } catch (error) {
      showToast('Accion fallida', error.message, 'error');
    }
    return;
  }

  const button = event.target.closest('button[data-action]');
  if (!button) {
    return;
  }

  button.disabled = true;
  try {
    const result = await handleProjectAction(button.dataset.action, button.dataset.id, button);
    if (result?.keepDetail) {
      return;
    }
    const fresh = projectById(button.dataset.id);
    if (fresh && detailDialog.open) {
      showProjectDetail(fresh);
    }
  } catch (error) {
    showToast('Accion fallida', error.message, 'error');
  } finally {
    button.disabled = false;
    button.classList.remove('is-loading');
  }
});

detailBody.addEventListener('submit', async (event) => {
  const autoRecoveryForm = event.target.closest?.('form[data-system-form="auto-recovery"]');
  if (autoRecoveryForm) {
    event.preventDefault();
    const submitButton = autoRecoveryForm.querySelector('button[type="submit"]');
    if (submitButton) {
      submitButton.disabled = true;
    }
    try {
      const data = new FormData(autoRecoveryForm);
      const intervalSeconds = Number(data.get('intervalSeconds') ?? 60);
      const startDelaySeconds = Number(data.get('startDelaySeconds') ?? 15);
      const payload = {
        enabled: data.get('enabled') === 'on',
        intervalMs: Math.round(intervalSeconds * 1000),
        startDelayMs: Math.round(startDelaySeconds * 1000),
      };
      const result = await api('/api/settings/recovery', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (state.recovery) {
        state.recovery.autoRecovery = result.autoRecovery;
      }
      if (state.system?.portal?.operations) {
        state.system.portal.operations.autoRecovery = result.autoRecovery;
      }
      await refresh({ silent: true });
      showAutoRecoveryConfig();
      showToast(
        'Autorecuperacion guardada',
        result.autoRecovery.enabled ? `Activa cada ${formatDurationMs(result.autoRecovery.intervalMs)}.` : 'StackDesk seguira en modo manual.',
      );
    } catch (error) {
      showToast('No se pudo guardar', error.message, 'error');
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
      }
    }
    return;
  }

  const form = event.target.closest?.('form[data-system-form="create-portal-user"]');
  if (!form) {
    return;
  }

  event.preventDefault();
  const submitButton = form.querySelector('button[type="submit"]');
  submitButton.disabled = true;
  try {
    const data = new FormData(form);
    const payload = {
      username: String(data.get('username') ?? '').trim(),
      role: String(data.get('role') ?? 'viewer'),
      password: String(data.get('password') ?? ''),
    };
    await api('/api/auth/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    form.reset();
    await refresh({ silent: true });
    showEnvironmentDetail();
    showToast('Usuario creado', `${payload.username} tiene rol ${payload.role}.`);
  } catch (error) {
    showToast('No se pudo crear usuario', error.message, 'error');
  } finally {
    submitButton.disabled = false;
  }
});

detailBody.addEventListener('input', (event) => {
  const viewer = event.target.closest?.('[data-log-viewer]');
  if (!viewer || !event.target.closest?.('[data-logs-filter]')) {
    return;
  }
  updateVisibleLogOutput(viewer.dataset.logViewer);
});

detailBody.addEventListener('change', (event) => {
  const viewer = event.target.closest?.('[data-log-viewer]');
  if (!viewer || !event.target.closest?.('[data-logs-filter]')) {
    return;
  }
  updateVisibleLogOutput(viewer.dataset.logViewer);
});

scanForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const projectPath = scanPathInput.value.trim();
  await runScan(projectPath);
});

scanPathInput.addEventListener('click', () => {
  if (!scanPathInput.value.trim()) {
    openFolderBrowser();
  }
});

$('#folder-picker').addEventListener('click', () => openFolderBrowser(scanPathInput.value.trim()));

$('#scan-clear').addEventListener('click', () => {
  clearScanPanel({ clearInput: true, toast: true });
  scanPathInput.focus();
});

$('#glossary').addEventListener('click', showGlossary);

folderBody.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-folder-action]');
  if (!button) {
    return;
  }

  const folderPath = button.dataset.path;
  if (button.dataset.folderAction === 'choose') {
    scanPathInput.value = folderPath;
    folderDialog.close();
    scanPathInput.focus();
    return;
  }

  if (button.dataset.folderAction === 'open') {
    await loadFolderBrowser(folderPath);
  }
});

folderBody.addEventListener('input', async (event) => {
  const input = event.target.closest('[data-folder-search]');
  if (!input) {
    return;
  }
  await loadFolderBrowser(state.folderBrowser?.path ?? '');
});

async function runScan(projectPath) {
  clearScanPanel({ clearInput: false, removeQuery: false });
  state.lastAiAnalysis = null;

  try {
    const scan = await api(`/api/projects/scan?path=${encodeURIComponent(projectPath)}`);
    let preview = null;
    if (!scan.needsReview && !state.projects.some((project) => project.id === scan.id || project.path === scan.path)) {
      preview = await api(`/api/projects/preview?path=${encodeURIComponent(projectPath)}&mode=traefik&start=1`);
    }
    renderScan(scan, preview);
  } catch (error) {
    showToast('Scan fallido', error.message, 'error');
    scanResult.classList.remove('is-hidden');
    scanResult.textContent = error.message;
  }
}

scanActions.addEventListener('click', async (event) => {
  const detailButton = event.target.closest('button[data-action]');
  if (detailButton) {
    try {
      await handleProjectAction(detailButton.dataset.action, detailButton.dataset.id, detailButton);
    } catch (error) {
      showToast('Accion fallida', error.message, 'error');
    }
    return;
  }

  const button = event.target.closest('button[data-scan-action]');
  if (!button) {
    return;
  }

  if (button.dataset.scanAction === 'clear') {
    clearScanPanel({ clearInput: true, toast: true });
    scanPathInput.focus();
    return;
  }

  if (!state.lastScan) {
    return;
  }

  if (button.dataset.scanAction === 'toggle-json') {
    const hidden = scanResult.classList.toggle('is-hidden');
    button.textContent = translateCopy(hidden ? 'Ver JSON' : 'Ocultar JSON');
    return;
  }

  if (button.dataset.scanAction === 'ai-analyze') {
    button.disabled = true;
    const previousText = button.textContent;
    button.textContent = translateCopy('Analizando...');
    try {
      const analysis = await api(`/api/projects/ai/analyze?path=${encodeURIComponent(state.lastScan.path)}`);
      state.lastAiAnalysis = analysis;
      renderScan(state.lastScan, state.lastPreview, analysis);
    } catch (error) {
      showToast('Analisis fallido', error.message, 'error');
    } finally {
      button.disabled = false;
      button.textContent = previousText;
    }
    return;
  }

  button.disabled = true;
    try {
      let project;
      if (button.dataset.scanAction === 'prepare-start' || button.dataset.scanAction === 'prepare-start-https') {
        const wantsHttps = button.dataset.scanAction === 'prepare-start-https';
      const previewParams = new URLSearchParams({
        path: state.lastScan.path,
        id: state.lastScan.id,
        name: state.lastScan.name,
        mode: 'traefik',
        start: '1',
      });
      if (wantsHttps) {
        previewParams.set('https', '1');
      }
      const preview = await api(`/api/projects/preview?${previewParams.toString()}`);
      state.lastPreview = preview;
      const onboardBody = {
        path: state.lastScan.path,
        id: state.lastScan.id,
        name: state.lastScan.name,
        mode: 'traefik',
        start: true,
        previewDigest: preview.planDigest,
      };
        if (wantsHttps) {
          onboardBody.https = true;
        }
        const ok = window.confirm(`Registrar y arrancar ${state.lastScan.name}: StackDesk aplicara el preview actual y ejecutara Docker Compose. No borra volumenes. Continuar?`);
        if (!ok) {
          return;
        }
        project = await api('/api/projects/onboard', {
          method: 'POST',
          body: JSON.stringify(onboardBody),
      });
    } else {
      project = await api('/api/projects', {
        method: 'POST',
        body: JSON.stringify({
          path: state.lastScan.path,
          id: state.lastScan.id,
          name: state.lastScan.name,
        }),
      });
    }

    showToast('Proyecto registrado', project.id);
    clearScanPanel({ clearInput: true });
    await refresh({ silent: true });
  } catch (error) {
    showToast('Registro fallido', error.message, 'error');
  } finally {
    button.disabled = false;
  }
});

function clearScanPanel(options = {}) {
  const clearInput = options.clearInput === true;
  const removeQuery = options.removeQuery !== false;
  state.lastScan = null;
  state.lastPreview = null;
  state.lastAiAnalysis = null;
  scanActions.innerHTML = '';
  scanResult.textContent = '';
  scanResult.classList.add('is-hidden');

  if (clearInput) {
    scanPathInput.value = '';
  }

  if (removeQuery) {
    const nextUrl = new URL(window.location.href);
    if (nextUrl.searchParams.has('scan')) {
      nextUrl.searchParams.delete('scan');
      const next = `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`;
      window.history.replaceState({}, '', next || window.location.pathname);
    }
  }

  if (options.toast) {
    showToast('Preview limpiado', 'El analisis de carpeta se ha retirado.');
  }
}

$('#refresh').addEventListener('click', () => refresh({ silent: true }));

for (const control of [projectSearchInput, projectStateFilter, projectRecipeFilter, projectAttentionFilter]) {
  control?.addEventListener('input', applyProjectFiltersFromControls);
  control?.addEventListener('change', applyProjectFiltersFromControls);
}

projectViewToggle?.addEventListener('click', () => {
  state.projectFilters.view = state.projectFilters.view === 'list' ? 'cards' : 'list';
  safeStorageSet('stackdesk.projectView', state.projectFilters.view);
  projectViewToggle.textContent = state.projectFilters.view === 'list' ? 'Tarjetas' : 'Lista';
  projectViewToggle.setAttribute('aria-pressed', String(state.projectFilters.view === 'list'));
  renderProjects();
  applyLanguage(projectViewToggle);
});

languageSwitch?.addEventListener('click', (event) => {
  const button = event.target.closest?.('button[data-language]');
  if (!button) {
    return;
  }

  setLanguage(button.dataset.language, { persist: true });
  renderAll();
  if (detailDialog.open) {
    applyLanguage(detailDialog);
  }
});

async function handleSystemAction(action, button = null) {
  const permissionBlock = systemWriteActionBlockReason(action);
  if (permissionBlock) {
    showToast('Accion no disponible', permissionBlock, 'warning');
    return;
  }

  if (action === 'doctor-detail') {
    showDoctorDetail();
    return;
  }

  if (action === 'environment-detail') {
    showEnvironmentDetail();
    return;
  }

  if (action === 'glossary') {
    showGlossary();
    return;
  }

  if (action === 'action-center') {
    showActionCenter();
    return;
  }

  if (action === 'infra-start') {
    if (button) {
      button.disabled = true;
    }
    try {
      await api('/api/infra/start', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      showToast('Traefik listo', 'Infraestructura arrancada');
      await refresh({ silent: true });
    } catch (error) {
      showToast('No se pudo arrancar Traefik', error.message, 'error');
    } finally {
      if (button) {
        button.disabled = false;
      }
    }
    return;
  }

  if (action === 'recovery-refresh') {
    if (button) {
      button.disabled = true;
    }
    try {
      state.recovery = await api('/api/recovery');
      renderSystem();
      showToast('Recovery actualizado', `${state.recovery.actions?.length ?? 0} acciones detectadas`);
    } catch (error) {
      showToast('Recovery fallido', error.message, 'error');
    } finally {
      if (button) {
        button.disabled = false;
      }
    }
    return;
  }

  if (action === 'recovery-config') {
    showAutoRecoveryConfig();
    return;
  }

  if (action === 'recovery-run') {
    await showRecoveryPreview();
    return;
  }

  if (action === 'recovery-execute') {
    if (button) {
      button.disabled = true;
      button.classList.add('is-loading');
    }
    try {
      const payload = await api('/api/recovery', {
        method: 'POST',
        body: JSON.stringify({ dryRun: false }),
      });
      const failed = (payload.results ?? []).filter((result) => !result.ok).length;
      showToast(failed ? 'Recovery con avisos' : 'Recovery completado', `${payload.results?.length ?? 0} acciones ejecutadas`, failed ? 'warning' : 'success');
      await refresh({ silent: true });
      detailKicker.textContent = 'Recovery';
      detailTitle.textContent = 'Recovery ejecutado';
      detailSubtitle.textContent = failed ? 'Completado con avisos' : 'Workspace recuperado';
      detailBody.innerHTML = renderRecoveryExecutionResult(payload);
      if (!detailDialog.open) {
        detailDialog.showModal();
      }
      applyLanguage(detailDialog);
    } catch (error) {
      showToast('Recovery fallido', error.message, 'error');
    } finally {
      if (button) {
        button.disabled = false;
        button.classList.remove('is-loading');
      }
    }
    return;
  }

  if (action !== 'doctor') {
    return;
  }

  state.doctorLoading = true;
  state.doctorError = null;
  renderSystem();
  try {
    state.doctor = await api('/api/doctor');
    const needsAttention = doctorNeedsAttention(state.doctor);
    showToast('Diagnostico completado', needsAttention ? 'Hay acciones pendientes' : 'Workspace listo', needsAttention ? 'warning' : 'success');
  } catch (error) {
    state.doctor = null;
    state.doctorError = error.message;
    showToast('Diagnostico fallido', error.message, 'error');
  } finally {
    state.doctorLoading = false;
    renderSystem();
  }
}

systemPanel.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-system-action]');
  if (!button) {
    return;
  }

  await handleSystemAction(button.dataset.systemAction, button);
});

$('#pause-refresh').addEventListener('click', (event) => {
  state.paused = !state.paused;
  event.currentTarget.textContent = state.paused ? 'Reanudar' : 'Pausar';
  event.currentTarget.setAttribute('aria-pressed', String(state.paused));
  renderAll();
});

authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  authSubmit.disabled = true;
  let usedBootstrapToken = false;
  try {
    const payload = {
      username: authUsername.value.trim(),
      password: authPassword.value,
    };
    const isBootstrap = state.auth?.hasUsers === false;
    const path = isBootstrap ? '/api/auth/bootstrap' : '/api/auth/login';
    const headers = {};
    if (isBootstrap && state.auth?.bootstrapTokenRequired) {
      headers['X-StackDesk-Write-Token'] = storedWriteToken() || getWriteToken();
      usedBootstrapToken = true;
    }
    await authApi(path, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    await refreshAuth();
    pendingAuth?.resolve();
    closeAuthDialog();
  } catch (error) {
    if (usedBootstrapToken && (error.status === 401 || error.status === 403)) {
      sessionStorage.removeItem(WRITE_TOKEN_STORAGE_KEY);
      updateWriteSessionState();
    }
    showToast('Acceso fallido', error.message, 'error');
  } finally {
    authSubmit.disabled = false;
  }
});

$('#auth-token').addEventListener('click', () => {
  try {
    getWriteToken();
    pendingAuth?.resolve();
    closeAuthDialog();
    showToast('Token admin local', 'Acciones de escritura desbloqueadas en esta pestana.');
  } catch (error) {
    showToast('Token cancelado', error.message, 'warning');
  }
});

authCancel.addEventListener('click', () => {
  pendingAuth?.reject(new Error('Acceso cancelado.'));
  closeAuthDialog();
});

sessionDialog.addEventListener('close', () => {
  sessionButton.setAttribute('aria-expanded', 'false');
});

sessionLogoutButton.addEventListener('click', async () => {
  sessionLogoutButton.disabled = true;
  try {
    await endCurrentAccess();
  } finally {
    sessionLogoutButton.disabled = false;
  }
});

sessionButton.addEventListener('click', async () => {
  if (state.auth?.session || hasWriteToken()) {
    showSessionDialog();
    return;
  }

  try {
    await requestAuth();
    await refresh({ silent: true });
    showToast('Sesion local', 'Acciones desbloqueadas para tu rol.');
  } catch (error) {
    showToast('Sesion bloqueada', error.message, 'warning');
  } finally {
    updateWriteSessionState();
  }
});

$('#infra-start').addEventListener('click', async (event) => {
  event.currentTarget.disabled = true;
  try {
    await api('/api/infra/start', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    showToast('Traefik listo', 'Infraestructura arrancada');
    await refresh({ silent: true });
  } catch (error) {
    showToast('No se pudo arrancar Traefik', error.message, 'error');
  } finally {
    event.currentTarget.disabled = false;
  }
});

function startAutoRefresh() {
  window.clearInterval(refreshTimer);
  refreshTimer = window.setInterval(() => {
    if (!state.paused) {
      refresh({ silent: true });
    }
  }, 10000);
}

async function boot() {
  applyLanguage();
  updateWriteSessionState();
  await refreshAuth();
  if (!hasReadAccess()) {
    renderLockedState('Inicia sesion para ver el inventario local de StackDesk.');
    requestAuthAndRefresh();
    startAutoRefresh();
    return;
  }
  await refresh();
  const initialScanPath = new URLSearchParams(window.location.search).get('scan');
  if (initialScanPath) {
    setView('add');
    $('#scan-path').value = initialScanPath;
    await runScan(initialScanPath);
  }
  startAutoRefresh();
}

boot();
