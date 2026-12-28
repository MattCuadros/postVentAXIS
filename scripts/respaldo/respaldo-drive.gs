/**
 * Respaldo diario de PostventAXIS en Google Drive (Google Apps Script).
 *
 * Instalación: script.google.com → Nuevo proyecto → pegar este archivo → elegir «instalar» → Ejecutar.
 * El registro muestra un CÓDIGO DE VINCULACIÓN: no es la clave (es su huella) y se puede compartir para activarlo.
 * Después, ejecutar «respaldar» una vez para hacer la primera copia.
 *
 * Todos los días cerca de las 12:00 (hora de Chile):
 *   - Datos/postventaxis-AAAA-MM-DD.json.gz  copia completa (30 días, y la primera de cada mes por 12 meses)
 *   - Archivos/<bucket>/…                    solo fotos, documentos y videos nuevos o cambiados
 */
var SERVICIO = 'https://sjidudkwvoehmzlexldi.supabase.co/functions/v1/respaldo';
var CARPETA = 'Respaldo PostventAXIS';
var ZONA = 'America/Santiago';
var DIAS = 30;
var MESES = 12;
var LIMITE_MS = 4.5 * 60 * 1000; // Google corta cada ejecución a los 6 minutos.
var NOMBRE = /^postventaxis-(\d{4})-(\d{2})-(\d{2})\.json\.gz$/;

function instalar() {
  var props = PropertiesService.getUserProperties();
  if (!props.getProperty('clave')) props.setProperty('clave', (Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  carpeta_();
  quitarProgramas_(['respaldar', 'copiarArchivos']);
  ScriptApp.newTrigger('respaldar').timeBased().atHour(12).nearMinute(0).everyDays(1).inTimezone(ZONA).create();
  Logger.log('Respaldo programado todos los días cerca de las 12:00.');
  Logger.log('CÓDIGO DE VINCULACIÓN: ' + hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, props.getProperty('clave'))));
}

function respaldar() {
  try {
    var texto = pedir_({ accion: 'datos' });
    var copia = JSON.parse(texto);
    ['users', 'projects', 'units', 'tickets'].forEach(function (tabla) {
      if (!copia.datos || !copia.datos[tabla] || copia.datos[tabla].length === 0) throw new Error('La copia llegó incompleta: falta «' + tabla + '».');
    });
    if (!copia.esquema || copia.esquema.tablas.length === 0) throw new Error('La copia llegó sin la estructura de la base.');

    var carpeta = subcarpeta_(carpeta_(), 'Datos');
    var nombre = 'postventaxis-' + Utilities.formatDate(new Date(), ZONA, 'yyyy-MM-dd') + '.json.gz';
    var anteriores = listar_(carpeta.getFilesByName(nombre));
    var archivo = carpeta.createFile(Utilities.gzip(Utilities.newBlob(texto, 'application/json', nombre), nombre));
    // Se vuelve a leer lo guardado: una copia que no se puede abrir no cuenta.
    var leido = Utilities.ungzip(archivo.getBlob().setContentType('application/x-gzip')).getDataAsString('UTF-8');
    if (leido !== texto) { archivo.setTrashed(true); throw new Error('La copia guardada en Drive no coincide con la descargada.'); }
    anteriores.forEach(function (viejo) { viejo.setTrashed(true); });
    limpiar_(carpeta);
    PropertiesService.getUserProperties().setProperty('ultimo', new Date().toISOString());
    Logger.log('Datos respaldados: ' + nombre + ' (' + copia.datos.tickets.length + ' requerimientos, ' + copia.datos.units.length + ' unidades).');
    copiarArchivos();
    if (Utilities.formatDate(new Date(), ZONA, 'dd') === '01') avisar_('Respaldo de PostventAXIS funcionando', 'La copia de hoy se guardó y se comprobó. Recibirás este aviso el primer día de cada mes: si un mes no llega, revisa el respaldo.');
  } catch (error) {
    avisar_('Falló el respaldo de PostventAXIS', 'El respaldo de hoy no se completó.\n\nMotivo: ' + error.message + '\n\nLas copias anteriores siguen en tu Drive, en «' + CARPETA + '».');
    throw error;
  }
}

/** Copia lo que falta. Si se acaba el tiempo, sigue sola un minuto después. */
function copiarArchivos() {
  var inicio = Date.now();
  quitarProgramas_(['copiarArchivos']);
  try {
    var raiz = subcarpeta_(carpeta_(), 'Archivos');
    var lista = JSON.parse(pedir_({ accion: 'archivos' })).filter(function (a) { return a.bytes !== 0; }); // Supabase deja marcadores vacíos
    var porBucket = {};
    lista.forEach(function (a) { (porBucket[a.bucket] = porBucket[a.bucket] || []).push(a); });
    var copiados = 0;
    // «postventa» (fotos y documentos) antes que «capsulas».
    var buckets = Object.keys(porBucket).sort().reverse();
    for (var b = 0; b < buckets.length; b++) {
      var destino = subcarpeta_(raiz, buckets[b]);
      var guardados = {};
      listar_(destino.getFiles()).forEach(function (f) { guardados[f.getName()] = f; });
      var faltan = porBucket[buckets[b]].filter(function (a) {
        var previo = guardados[nombreArchivo_(a.ruta)];
        return !previo || previo.getDescription() !== a.version;
      });
      for (var i = 0; i < faltan.length; i += 10) {
        var tanda = faltan.slice(i, i + 10);
        var enlaces = {};
        JSON.parse(pedir_({ accion: 'enlaces', bucket: buckets[b], rutas: tanda.map(function (a) { return a.ruta; }) }))
          .forEach(function (e) { enlaces[e.ruta] = e.url; });
        for (var j = 0; j < tanda.length; j++) {
          if (Date.now() - inicio > LIMITE_MS) {
            ScriptApp.newTrigger('copiarArchivos').timeBased().after(60 * 1000).create();
            Logger.log(copiados + ' archivos copiados; el resto sigue solo en un minuto.');
            return;
          }
          var a = tanda[j];
          if (!enlaces[a.ruta]) throw new Error('No se pudo descargar ' + a.ruta);
          var res = UrlFetchApp.fetch(enlaces[a.ruta], { muteHttpExceptions: true });
          if (res.getResponseCode() !== 200) throw new Error('No se pudo descargar ' + a.ruta + ' (' + res.getResponseCode() + ')');
          var blob = res.getBlob();
          if (a.bytes !== null && blob.getBytes().length !== a.bytes) throw new Error('El archivo ' + a.ruta + ' llegó incompleto.');
          var nuevo = destino.createFile(blob.setName(nombreArchivo_(a.ruta)));
          nuevo.setDescription(a.version);
          if (guardados[nuevo.getName()]) guardados[nuevo.getName()].setTrashed(true);
          copiados++;
        }
      }
    }
    Logger.log('Archivos al día: ' + copiados + ' nuevos, ' + lista.length + ' en total.');
  } catch (error) {
    avisar_('Falló la copia de archivos de PostventAXIS', 'Los datos se respaldan por separado, pero hoy no se terminaron de copiar las fotos y documentos.\n\nMotivo: ' + error.message + '\n\nSe reintenta mañana.');
    throw error;
  }
}

/** Muestra el estado sin cambiar nada. */
function estado() {
  var datos = listar_(subcarpeta_(carpeta_(), 'Datos').getFiles()).map(function (f) { return f.getName(); }).sort();
  Logger.log('Último respaldo correcto: ' + (PropertiesService.getUserProperties().getProperty('ultimo') || 'ninguno'));
  Logger.log(datos.length + ' copias: ' + datos.join(', '));
}

function pedir_(cuerpo) {
  var res = UrlFetchApp.fetch(SERVICIO, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(cuerpo), muteHttpExceptions: true,
    headers: { 'x-respaldo-clave': PropertiesService.getUserProperties().getProperty('clave') || '' },
  });
  if (res.getResponseCode() === 401) throw new Error('La clave no está vinculada. Ejecuta «instalar» y comparte el código de vinculación.');
  if (res.getResponseCode() !== 200) throw new Error('El servicio respondió ' + res.getResponseCode() + '.');
  return res.getContentText('UTF-8');
}

/** Conserva los últimos DIAS días y la primera copia de cada mes durante MESES meses. Solo toca copias propias. */
function limpiar_(carpeta) {
  var hoy = Date.now();
  var primeras = {};
  var copias = listar_(carpeta.getFiles()).filter(function (f) { return NOMBRE.test(f.getName()); })
    .sort(function (a, b) { return a.getName() < b.getName() ? -1 : 1; });
  copias.forEach(function (f) {
    var m = NOMBRE.exec(f.getName());
    var edad = (hoy - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86400000;
    var mes = m[1] + m[2];
    var primera = !primeras[mes];
    primeras[mes] = true;
    if (edad > DIAS && !(primera && edad <= MESES * 31)) f.setTrashed(true);
  });
}

function carpeta_() {
  var props = PropertiesService.getUserProperties();
  var id = props.getProperty('carpeta');
  if (id) {
    try { var c = DriveApp.getFolderById(id); if (!c.isTrashed()) return c; } catch (e) { /* se crea otra */ }
  }
  var nueva = DriveApp.createFolder(CARPETA);
  nueva.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  nueva.setDescription('Contiene datos personales de propietarios. No compartir.');
  props.setProperty('carpeta', nueva.getId());
  return nueva;
}

function subcarpeta_(padre, nombre) {
  var it = padre.getFoldersByName(nombre);
  return it.hasNext() ? it.next() : padre.createFolder(nombre);
}

function listar_(it) { var r = []; while (it.hasNext()) r.push(it.next()); return r; }
function nombreArchivo_(ruta) { return ruta.replace(/\//g, '__'); }
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function avisar_(asunto, texto) { MailApp.sendEmail(Session.getEffectiveUser().getEmail(), asunto, texto); }
function quitarProgramas_(nombres) {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (nombres.indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
}
